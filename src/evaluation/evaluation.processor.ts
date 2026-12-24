
import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { RedisLockService } from '../redis/redis-lock.service';
import { Job } from 'bullmq';

import { PrismaService } from '../prisma/prisma.service';
import { LinuxFilesystemEvaluator } from './evaluators/linux-filesystem.evaluator';
import { EvaluationRegistry } from './evaluation.registry';

interface EvaluateAttemptJob {
  attemptId: string;
}

@Processor('challenge-evaluation', { concurrency: 5 })
export class EvaluationProcessor extends WorkerHost {
  private readonly logger = new Logger(EvaluationProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly evaluationRegistry: EvaluationRegistry,
    private readonly redisLock: RedisLockService,
  ) {
    super();
  }

  @OnWorkerEvent('completed')
async onCompleted(job: Job): Promise<void> {
  try {
    await this.redisLock.recordJobCompleted('evaluation');
  } catch (error) {
    this.logger.error(
      'Failed to record evaluation worker completion metrics',
      error instanceof Error ? error.stack : String(error),
    );
  }
}

@OnWorkerEvent('failed')
async onFailed(job: Job, error: Error): Promise<void> {
  const maxAttempts = job.opts.attempts ?? 1;

  const isFinalFailure =
    error.name === 'UnrecoverableError' ||
    job.attemptsMade >= maxAttempts;

  if (!isFinalFailure) {
    return;
  }

  try {
    await this.redisLock.recordJobFailed('evaluation');
  } catch (metricError) {
    this.logger.error(
      'Failed to record evaluation worker failure metrics',
      metricError instanceof Error
        ? metricError.stack
        : String(metricError),
    );
  }
}

  async process(job: Job<EvaluateAttemptJob>): Promise<void> {
    const { attemptId } = job.data;

    if (job.name !== 'evaluate-attempt' || !attemptId) {
      throw new Error('Invalid evaluation job');
    }

    const attempt = await this.prisma.challengeAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        userId: true,
        challengeId: true,
        evaluationStatus: true,
        challenge: {
          select: {
            evaluationType: true,
            evaluationConfig: true,
            xpReward: true,
          },
        },
      },
    });

    if (!attempt) {
      throw new Error(`Attempt ${attemptId} not found`);
    }

    // A previous worker may have completed this job before a retry.
    if (
      attempt.evaluationStatus === 'PASSED' ||
      attempt.evaluationStatus === 'FAILED'
    ) {
      this.logger.warn(`Evaluation ${attemptId} is already terminal`);
      return;
    }

    if (
      attempt.evaluationStatus !== 'QUEUED' &&
      attempt.evaluationStatus !== 'RUNNING'
    ) {
      throw new Error(
        `Attempt ${attemptId} cannot be evaluated from status ${attempt.evaluationStatus}`,
      );
    }

    if (!attempt.challenge.evaluationConfig) {
      throw new Error(`Missing evaluation configuration for ${attemptId}`);
    }
    
    const evaluator = this.evaluationRegistry.getEvaluator(
      attempt.challenge.evaluationType,
    );

    await this.prisma.challengeAttempt.update({
      where: { id: attemptId },
      data: { evaluationStatus: 'RUNNING' },
    });

    this.logger.log(`Evaluating attempt ${attemptId}`);

    // Infrastructure errors are allowed to reach BullMQ for retry.
    const result = await evaluator.evaluate(
      attemptId,
      attempt.challenge.evaluationConfig,
    );

    await this.prisma.$transaction(async (tx) => {
      const completedAt = new Date();

      await tx.challengeAttempt.update({
        where: { id: attemptId },
        data: {
          evaluationStatus: result.passed ? 'PASSED' : 'FAILED',
          evaluationResult: result as any,
          evaluationCompletedAt: completedAt,
          score: result.score,
          ...(result.passed
            ? { isCompleted: true, completedAt }
            : {}),
        },
      });

      const progress = await tx.challengeProgress.findUnique({
        where: {
          userId_challengeId: {
            userId: attempt.userId,
            challengeId: attempt.challengeId,
          },
        },
        select: {
          id: true,
          bestScore: true,
          earnedXp: true,
          status: true,
          completedAt: true,
        },
      });

      if (!progress) {
        throw new Error(`Challenge progress not found for ${attemptId}`);
      }

      await tx.challengeProgress.update({
        where: { id: progress.id },
        data: {
          bestScore: Math.max(progress.bestScore, result.score),
          ...(result.passed
            ? {
                status: 'COMPLETED',
                completedAt: progress.completedAt ?? completedAt,
              }
            : {}),
        },
      });

      if (result.passed) {
        const idempotencyKey =
          `challenge-completed:${attempt.userId}:${attempt.challengeId}`;

        const xpTransaction = await tx.xPTransaction.createMany({
          data: {
            userId: attempt.userId,
            challengeId: attempt.challengeId,
            amount: attempt.challenge.xpReward,
            reason: 'CHALLENGE_COMPLETED',
            idempotencyKey,
          },
          skipDuplicates: true,
        });

        // Award XP only if this is the first successful completion.
        if (xpTransaction.count === 1) {
          await tx.user.update({
            where: { id: attempt.userId },
            data: { totalXp: { increment: attempt.challenge.xpReward } },
          });

          await tx.challengeProgress.update({
            where: { id: progress.id },
            data: {
              earnedXp: { increment: attempt.challenge.xpReward },
            },
          });
        }
      }
    });

    this.logger.log(
      `Evaluation completed for ${attemptId}: ${result.passed ? 'PASSED' : 'FAILED'}, score ${result.score}`,
    );
  }
}
