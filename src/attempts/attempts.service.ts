
import {
    BadRequestException,
    Injectable,
    NotFoundException,
    ServiceUnavailableException,
  } from '@nestjs/common';
  import { InjectQueue } from '@nestjs/bullmq';
  import { Queue } from 'bullmq';
  
  import { PrismaService } from '../prisma/prisma.service';
  import { ExecuteCommandDto } from './dto/execute-command.dto';
  
  interface ExecuteCommandJobData {
    executionId: string;
    attemptId: string;
    userId: string;
    challengeId: string;
    sequence: number;
    command: string;
  }
  
  @Injectable()
  export class AttemptsService {
    constructor(
      private readonly prisma: PrismaService,
  
      @InjectQueue('challenge-execution')
      private readonly executionQueue: Queue,
    ) {}
  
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
  
      // Create a persistent command record and allocate its sequence.
      const execution = await this.prisma.$transaction(async (tx) => {
        // Lock this attempt row to serialize command sequence allocation.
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
          },
        });
  
        if (!attempt) {
          throw new NotFoundException('Challenge attempt not found');
        }
  
        if (attempt.isCompleted) {
          throw new BadRequestException(
            'Cannot execute commands on a completed attempt',
          );
        }
  
        const lastExecution = await tx.commandExecution.findFirst({
          where: { attemptId },
          orderBy: { sequence: 'desc' },
          select: { sequence: true },
        });
  
        const sequence = (lastExecution?.sequence ?? 0) + 1;
  
        // BullMQ job IDs must not contain colons.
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
            createdAt: true,
          },
        });
  
        return {
          ...commandExecution,
          userId: attempt.userId,
          challengeId: attempt.challengeId,
          queueJobId,
        };
      });
  
      const jobData: ExecuteCommandJobData = {
        executionId: execution.id,
        attemptId: execution.attemptId,
        userId: execution.userId,
        challengeId: execution.challengeId,
        sequence: execution.sequence,
        command: execution.command,
      };
  
      try {
        await this.executionQueue.add(
            'execute-command',
            jobData,
            {
              jobId: execution.queueJobId,
              attempts: 3,
              backoff: {
                type: 'exponential',
                delay: 1000,
              },
              removeOnComplete: 1000,
              removeOnFail: 5000,
            },
          );
      } catch {
        await this.prisma.commandExecution.update({
          where: { id: execution.id },
          data: {
            status: 'FAILED',
            stderr: 'Failed to submit command to execution queue',
            completedAt: new Date(),
          },
        });
  
        throw new ServiceUnavailableException(
          'Command execution service is temporarily unavailable',
        );
      }
  
      return {
        message: 'Command submitted successfully',
        data: {
          executionId: execution.id,
          attemptId: execution.attemptId,
          sequence: execution.sequence,
          jobId: execution.queueJobId,
          status: 'QUEUED',
        },
      };
    }
  }
  