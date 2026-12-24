
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { ExecuteCommandDto } from './dto/execute-command.dto';

@Injectable()
export class AttemptsService {
  constructor(private readonly prisma: PrismaService) {}

  async executeCommand(
    dto: ExecuteCommandDto,
    attemptId: string,
    userId: string,
  ) {
    if (!attemptId?.trim()) {
      throw new BadRequestException('Attempt ID is required');
    }

    if (!userId?.trim()) {
      throw new BadRequestException('Authenticated user ID is required');
    }

    if (!dto?.command?.trim()) {
      throw new BadRequestException('Command is required');
    }

    const execution = await this.prisma.$transaction(async (tx) => {
      // Serialize sequence allocation for this attempt.
      const lockedAttempts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "ChallengeAttempt"
        WHERE "id" = ${attemptId}
          AND "userId" = ${userId}
        FOR UPDATE
      `;

      if (lockedAttempts.length === 0) {
        throw new NotFoundException('Challenge attempt not found');
      }

      const attempt = await tx.challengeAttempt.findUnique({
        where: { id: attemptId },
        select: {
          id: true,
          userId: true,
          challengeId: true,
          isCompleted: true,
          evaluationStatus: true,
        },
      });

      if (!attempt) {
        throw new NotFoundException('Challenge attempt not found');
      }

      // if (attempt.isCompleted) {
      //   throw new BadRequestException(
      //     'Cannot execute commands on a completed attempt',
      //   );
      // }

      const lastExecution = await tx.commandExecution.findFirst({
        where: { attemptId },
        orderBy: { sequence: 'desc' },
        select: { sequence: true },
      });

      const sequence = (lastExecution?.sequence ?? 0) + 1;

      const queueJobId = `${attemptId}-${sequence}`;

      const commandExecution = await tx.commandExecution.create({
        data: {
          attemptId,
          sequence,
          command: dto.command,
          status: 'QUEUED',
          queueJobId,
        },
        select: {
          id: true,
          attemptId: true,
          sequence: true,
          command: true,
          status: true,
        },
      });

      // Persist the dispatch event in the same transaction.
      await tx.outboxEvent.create({
        data: {
          eventType: 'ATTEMPT_COMMAND_QUEUED',
          aggregateId: attemptId,
          payload: {
            attemptId,
            executionId: commandExecution.id,
          },
        },
      });

      return {
        ...commandExecution,
        queueJobId,
      };
    });

    return {
      message: 'Command submitted successfully',
      data: {
        executionId: execution.id,
        attemptId: execution.attemptId,
        sequence: execution.sequence,
        jobId: execution.queueJobId,
        status: execution.status,
      },
    };
  }
  async getExecutionStatus(attemptId: string, executionId: string) {
    if (!attemptId?.trim() || !executionId?.trim()) {
      throw new BadRequestException(
        'Both attemptId and executionId are required.',
      );
    }
  
    const execution = await this.prisma.commandExecution.findFirst({
      where: {
        id: executionId,
        attemptId: attemptId,
      },
      select: {
        id: true,
        attemptId: true,
        sequence: true,
        command: true,
        status: true,
        stdout: true,
        stderr: true,
        exitCode: true,
        startedAt: true,
        completedAt: true,
      },
    });
  
    if (!execution) {
      throw new NotFoundException(
        'Execution not found for the provided attemptId.',
      );
    }
  
    return {
      message: 'Execution status fetched successfully.',
      data: execution,
    };
  }
  async submitEvaluation(attemptId: string, userId: string) {
    if (!attemptId?.trim()) {
      throw new BadRequestException('Attempt ID is required');
    }
  
    if (!userId?.trim()) {
      throw new BadRequestException('Authenticated user ID is required');
    }
  
    return this.prisma.$transaction(async (tx) => {
      // Use the same lock as command submission.
      const lockedAttempts = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "ChallengeAttempt"
        WHERE "id" = ${attemptId}
          AND "userId" = ${userId}
        FOR UPDATE
      `;
  
      if (lockedAttempts.length === 0) {
        throw new NotFoundException('Challenge attempt not found');
      }
  
      const attempt = await tx.challengeAttempt.findUnique({
        where: { id: attemptId },
        select: {
          id: true, 
          isCompleted: true,
          evaluationStatus: true,
          challenge: {
            select: {
              evaluationType: true,
              evaluationConfig: true,
            },
          },
          executionSession: {
            select: {
              status: true,
              containerId: true,
            },
          },
        },
      });
  
      if (!attempt) {
        throw new NotFoundException('Challenge attempt not found');
      }
  
      if (attempt.isCompleted) {
        throw new ConflictException('Attempt is already completed');
      }
      
      if (attempt.challenge.evaluationType === 'NONE' ||
          !attempt.challenge.evaluationConfig) {
        throw new ConflictException(
          'This challenge does not support evaluation',
        );
      }
  
      if (
        attempt.evaluationStatus === 'QUEUED' ||
        attempt.evaluationStatus === 'RUNNING' ||
        attempt.evaluationStatus === 'PASSED'
      ) {
        throw new ConflictException(
          `Evaluation cannot be submitted while status is ${attempt.evaluationStatus}`,
        );
      }
  
      if (
        !attempt.executionSession ||
        attempt.executionSession.status !== 'READY' ||
        !attempt.executionSession.containerId
      ) {
        throw new ConflictException('Attempt sandbox is not ready');
      }
  
      const activeCommand = await tx.commandExecution.findFirst({
        where: {
          attemptId,
          status: {
            in: ['QUEUED', 'RUNNING'],
          },
        },
        select: { id: true },
      });
  
      if (activeCommand) {
        throw new ConflictException(
          'Wait for all commands to finish before submitting evaluation',
        );
      }
  
      await tx.challengeAttempt.update({
        where: { id: attemptId },
        data: {
          evaluationStatus: 'QUEUED',
          evaluationSubmittedAt: new Date(),
        },
      });
  
      const event = await tx.outboxEvent.create({
        data: {
          eventType: 'ATTEMPT_EVALUATION_QUEUED',
          aggregateId: attemptId,
          payload: { attemptId },
        },
      });
  
      return {
        message: 'Evaluation submitted successfully',
        data: {
          attemptId,
          evaluationStatus: 'QUEUED',
          eventId: event.id,
        },
      };
    });
  }

  async getEvaluationStatus(attemptId: string, userId: string) {
    if (!attemptId?.trim()) {
      throw new BadRequestException('Attempt ID is required');
    }
  
    if (!userId?.trim()) {
      throw new BadRequestException('Authenticated user ID is required');
    }
  
    const attempt = await this.prisma.challengeAttempt.findFirst({
      where: {
        id: attemptId,
        userId,
      },
      select: {
        id: true,
        evaluationStatus: true,
        evaluationResult: true,
        evaluationSubmittedAt: true,
        evaluationCompletedAt: true,
        score: true,
        isCompleted: true,
      },
    });
  
    if (!attempt) {
      throw new NotFoundException('Challenge attempt not found');
    }
  
    return {
      message: 'Evaluation status fetched successfully',
      data: {
        attemptId: attempt.id,
        evaluationStatus: attempt.evaluationStatus,
        evaluationResult: attempt.evaluationResult,
        evaluationSubmittedAt: attempt.evaluationSubmittedAt,
        evaluationCompletedAt: attempt.evaluationCompletedAt,
        score: attempt.score,
        isCompleted: attempt.isCompleted,
      },
    };
  }
}
