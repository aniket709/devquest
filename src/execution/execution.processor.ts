
import { Logger } from '@nestjs/common';
import {OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job,UnrecoverableError } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { RedisLockService, AttemptLock } from '../redis/redis-lock.service';
import { SandboxManagerService } from './sandbox/sandbox-manager.service';

import { validateOrReject } from 'class-validator';
import { ExecuteCommandJobDto } from './dto/execute-command-job.dto';

import { WorkspaceInitializerService } from './workspace/workspace-initializer.service';


@Processor('challenge-execution', { concurrency: 10 })
export class ExecutionProcessor extends WorkerHost {
  private readonly logger = new Logger(ExecutionProcessor.name);

  private readonly lockTtlMs = 30_000;
  private readonly lockRenewalIntervalMs = 10_000;
  // private readonly orderingTimeoutMs = 120_000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisLock: RedisLockService,
    private readonly sandboxManager: SandboxManagerService,
    private readonly workspaceInitializer: WorkspaceInitializerService,
  ) {
    super();
  }

  @OnWorkerEvent('completed')
async onCompleted(job: Job): Promise<void> {
  try {
    await this.redisLock.recordJobCompleted('execution');
  } catch (error) {
    this.logger.error(
      'Failed to record execution worker completion metrics',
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
    await this.redisLock.recordJobFailed('execution');
  } catch (metricError) {
    this.logger.error(
      'Failed to record execution worker failure metrics',
      metricError instanceof Error
        ? metricError.stack
        : String(metricError),
    );
  }
}

  async process(job: Job<ExecuteCommandJobDto>): Promise<void> {
    const data = await this.validateJobData(job.data);

    this.logger.log(
      `[JOB RECEIVED] Job ID: ${job.id} | Attempt ID: ${data.attemptId}`,
    );

    const {
      executionId,
      attemptId,
      sequence,
      command,
    } = data;

    this.logger.log(`[COMMAND DETAILS] Execution ID: ${executionId}`);
    this.logger.log(`[COMMAND DETAILS] Sequence: ${sequence}`);
    this.logger.log(`[COMMAND DETAILS] Command: ${command}`);
    this.logger.log(
      `Processing command ${executionId}, attempt ${attemptId}, sequence ${sequence}`,
    );

    let lock: AttemptLock | null = null;
    let renewalTimer: ReturnType<typeof setTimeout> | undefined;
    let renewalInProgress: Promise<void> | null = null;
    let heartbeatStopped = false;
    let lockLost = false;

    try {
      const renewLock = async (): Promise<void> => {
        try {
          const renewed = await this.redisLock.renew(
            lock!,
            this.lockTtlMs,
          );
      
          if (!renewed) {
            lockLost = true;
      
            this.logger.error(
              `Execution lock lost for attempt ${attemptId}`,
            );
          }
        } catch (error) {
          lockLost = true;
      
          this.logger.error(
            `Failed to renew lock for attempt ${attemptId}`,
            error instanceof Error ? error.stack : String(error),
          );
        } finally {
          renewalInProgress = null;
      
          // Schedule another renewal only after this one finishes.
          if (!heartbeatStopped && !lockLost) {
            renewalTimer = setTimeout(() => {
              renewalInProgress = renewLock();
            }, this.lockRenewalIntervalMs);
          }
        }
      };
      
      // Schedule the first renewal.
      renewalTimer = setTimeout(() => {
        renewalInProgress = renewLock();
      }, this.lockRenewalIntervalMs);

      const execution = await this.prisma.commandExecution.findUnique({
        where: { id: executionId },
        select: {
          id: true,
          attemptId: true,
          sequence: true,
          command: true,
          status: true,
        },
      });

      if (
        !execution ||
        execution.attemptId !== attemptId ||
        execution.sequence !== sequence ||
        execution.command !== command
      ) {
        throw new Error('Command execution record does not match the job');
      }

      if (execution.status === 'COMPLETED') {
        this.logger.warn(`Execution ${executionId} already completed`);
        return;
      }

      const sandboxId = await this.ensureSandboxSession(attemptId);

      if (lockLost) {
        throw new Error('Execution lock was lost before command execution');
      }

      await this.prisma.commandExecution.update({
        where: { id: executionId },
        data: {
          status: 'RUNNING',
          startedAt: new Date(),
          stderr: null,
          stdout: null,
          exitCode: null,
        },
      });

      await this.prisma.attemptExecutionSession.update({
        where: { attemptId },
        data: { status: 'RUNNING' },
      });
    
      this.logger.log(`[EXECUTING] ${command}`);
      this.logger.log(`[EXECUTING] Sandbox ID: ${sandboxId}`);

      const result = await this.sandboxManager.executeCommand(
        sandboxId,
        command,
        {
          timeoutMs: 10_000,
        },
      );

      if (lockLost) {
        throw new Error('Execution lock was lost during command execution');
      }

      await this.prisma.commandExecution.update({
        where: { id: executionId },
        data: {
          status: 'COMPLETED',
          stdout: result.stdout,
          stderr: result.stderr,
          exitCode: result.exitCode,
          completedAt: new Date(),
        },
      });

      await this.prisma.attemptExecutionSession.update({
        where: { attemptId },
        data: {
          status: 'READY',
          lastActivityAt: new Date(),
          errorMessage: null,
        },
      });

      this.logger.log(
        `Command ${executionId} completed with exit code ${result.exitCode}`,
      );
      this.logger.log(`[EXECUTION RESULT] Exit code: ${result.exitCode}`);
       this.logger.log(`[EXECUTION RESULT] stdout: ${result.stdout}`);
       this.logger.log(`[EXECUTION RESULT] stderr: ${result.stderr}`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      const maxAttempts = job.opts.attempts ?? 1;
      const isFinalAttempt =
  error instanceof UnrecoverableError ||
  job.attemptsMade + 1 >= maxAttempts;

      this.logger.error(
        `Command execution ${executionId} failed: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );

      try {
        await this.prisma.commandExecution.update({
          where: { id: executionId },
          data: {
            status: isFinalAttempt ? 'FAILED' : 'QUEUED',
            stderr: message,
            completedAt: isFinalAttempt ? new Date() : null,
          },
        });

      } catch (dbError) {
        this.logger.error(
          `Could not persist failure for ${executionId}`,
          dbError instanceof Error ? dbError.stack : String(dbError),
        );
      }

      throw error;
    }
    finally {
      // Stop scheduling new heartbeat renewals.
      heartbeatStopped = true;
    
      if (renewalTimer) {
        clearTimeout(renewalTimer);
      }
    
      // Wait for any ongoing renewal before releasing the lock.
      if (renewalInProgress) {
        await renewalInProgress;
      }
    
      if (lock) {
        try {
          await this.redisLock.release(lock);
        } catch (error) {
          this.logger.error(
            `Failed to release execution lock for ${attemptId}`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      }
    }
  }

/**
 * Serializes commands belonging to the same attempt.
 *
 * Acquires the lock once. If an earlier command is still pending,
 * releases the lock and lets BullMQ retry this job later.
 */
private async acquireOrderedLock(
  attemptId: string,
  sequence: number,
): Promise<AttemptLock> {
  const lock = await this.redisLock.acquire(
    attemptId,
    this.lockTtlMs,
  );

  if (!lock) {
    throw new Error(
      `Another command is currently executing for attempt ${attemptId}`,
    );
  }

  try {
    const failedExecution =
      await this.prisma.commandExecution.findFirst({
        where: {
          attemptId,
          sequence: { lt: sequence },
          status: 'FAILED',
        },
        select: {
          sequence: true,
        },
        orderBy: { sequence: 'asc' },
      });

    if (failedExecution) {
      throw new UnrecoverableError(
        `Cannot execute sequence ${sequence} because earlier sequence ${failedExecution.sequence} failed.`,
      );
    }

    const previousExecution =
      await this.prisma.commandExecution.findFirst({
        where: {
          attemptId,
          sequence: { lt: sequence },
          status: {
            in: ['QUEUED', 'RUNNING'],
          },
        },
        select: {
          sequence: true,
          status: true,
        },
        orderBy: { sequence: 'asc' },
      });

    if (previousExecution) {
      throw new Error(
        `Waiting for earlier command sequence ${previousExecution.sequence} to finish`,
      );
    }

    return lock;
  } catch (error) {
    await this.redisLock.release(lock).catch(() => false);
    throw error;
  }
}
 /**
 * Ensures one recoverable sandbox exists for each challenge attempt.
 *
 * Existing containers are verified through the adapter before reuse.
 * A missing or failed container is never silently replaced because doing
 * so could destroy the user's previous terminal state.
 */
// private async ensureSandboxSession(attemptId: string): Promise<string> {
//     const existingSession =
//       await this.prisma.attemptExecutionSession.findUnique({
//         where: { attemptId },
//       });
  
//     if (existingSession?.status === 'FAILED') {
//       throw new Error(
//         `Sandbox session for attempt ${attemptId} has failed. ` +
//           'Automatic recreation is not allowed.',
//       );
//     }
  
//     if (existingSession?.containerId) {
//       const session = await this.sandboxManager.getSession(
//         existingSession.containerId,
//       );
  
//       if (!session) {
//         const message =
//           'Previously allocated sandbox no longer exists or is unavailable';
  
//         await this.prisma.attemptExecutionSession.update({
//           where: { attemptId },
//           data: {
//             status: 'FAILED',
//             errorMessage: message,
//           },
//         });
  
//         throw new Error(
//           `Sandbox recovery failed for attempt ${attemptId}: ${message}`,
//         );
//       }
  
//       if (existingSession.status !== 'READY') {
//         await this.prisma.attemptExecutionSession.update({
//           where: { attemptId },
//           data: {
//             status: 'READY',
//             lastActivityAt: new Date(),
//             errorMessage: null,
//           },
//         });
//       }
  
//       return session.sandboxId;
//     }
  
//     if (
//       existingSession &&
//       existingSession.status !== 'PROVISIONING'
//     ) {
//       throw new Error(
//         `Cannot provision sandbox for attempt ${attemptId} ` +
//           `from status ${existingSession.status}`,
//       );
//     }
  
//     await this.prisma.attemptExecutionSession.upsert({
//       where: { attemptId },
//       create: {
//         attemptId,
//         status: 'PROVISIONING',
//       },
//       update: {
//         status: 'PROVISIONING',
//         errorMessage: null,
//       },
//     });
  
//     try {
//       const session = await this.sandboxManager.createSession(attemptId);
  
//       await this.prisma.attemptExecutionSession.update({
//         where: { attemptId },
//         data: {
//           containerId: session.sandboxId,
//           status: 'READY',
//           lastActivityAt: new Date(),
//           errorMessage: null,
//         },
//       });
  
//       return session.sandboxId;
//     } catch (error) {
//       const message =
//         error instanceof Error ? error.message : String(error);
  
//       await this.prisma.attemptExecutionSession.update({
//         where: { attemptId },
//         data: {
//           status: 'FAILED',
//           errorMessage: message,
//         },
//       });
  
//       throw error;
//     }
//   }

private async ensureSandboxSession(attemptId: string): Promise<string> {
  const attempt = await this.prisma.challengeAttempt.findUnique({
    where: { id: attemptId },
    select: {
      challenge: {
        select: {
          workspaceConfig: true,
        },
      },
    },
  });

  if (!attempt) {
    throw new Error(`Challenge attempt ${attemptId} not found`);
  }

  const workspaceConfig = attempt.challenge.workspaceConfig;

  this.logger.log(`[SANDBOX] Checking session for attempt ${attemptId}`);
  const existingSession =
    await this.prisma.attemptExecutionSession.findUnique({
      where: { attemptId },
    });

  if (existingSession?.status === 'FAILED') {
    throw new Error(
      `Sandbox session for attempt ${attemptId} has failed. ` +
        'Automatic recreation is not allowed.',
    );
  }



  // Recover an existing container.
  if (existingSession?.containerId) {
    this.logger.log(
      `[SANDBOX] Reusing existing container: ${existingSession.containerId}`,
    )
    const session = await this.sandboxManager.getSession(
      existingSession.containerId,
    );

    if (!session) {
      const message =
        'Previously allocated sandbox no longer exists or is unavailable';

      await this.prisma.attemptExecutionSession.update({
        where: { attemptId },
        data: {
          status: 'FAILED',
          errorMessage: message,
        },
      });

      throw new Error(
        `Sandbox recovery failed for attempt ${attemptId}: ${message}`,
      );
    }

    // Only PROVISIONING sessions need workspace initialization.
    if (existingSession.status === 'PROVISIONING') {
      await this.workspaceInitializer.initialize(
        session.sandboxId,
        workspaceConfig,
      );
      this.logger.log(`[WORKSPACE] Initialized for attempt ${attemptId}`);
    }

    await this.prisma.attemptExecutionSession.update({
      where: { attemptId },
      data: {
        status: 'READY',
        lastActivityAt: new Date(),
        errorMessage: null,
      },
    });

    return session.sandboxId;
  }

  if (
    existingSession &&
    existingSession.status !== 'PROVISIONING'
  ) {
    throw new Error(
      `Cannot provision sandbox for attempt ${attemptId} ` +
        `from status ${existingSession.status}`,
    );
  }

  await this.prisma.attemptExecutionSession.upsert({
    where: { attemptId },
    create: {
      attemptId,
      status: 'PROVISIONING',
    },
    update: {
      status: 'PROVISIONING',
      errorMessage: null,
    },
  });

  try {
    this.logger.log(`[SANDBOX] Creating new container for attempt ${attemptId}`);
    const session = await this.sandboxManager.createSession(attemptId);

    // Save the container ID but keep the session PROVISIONING.
    await this.prisma.attemptExecutionSession.update({
      where: { attemptId },
      data: {
        containerId: session.sandboxId,
        status: 'PROVISIONING',
      },
    });

    // Initialize before making the session available to commands.
    await this.workspaceInitializer.initialize(
      session.sandboxId,
      workspaceConfig,
    );

    await this.prisma.attemptExecutionSession.update({
      where: { attemptId },
      data: {
        status: 'READY',
        lastActivityAt: new Date(),
        errorMessage: null,
      },
    });

    return session.sandboxId;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    await this.prisma.attemptExecutionSession.update({
      where: { attemptId },
      data: {
        status: 'FAILED',
        errorMessage: message,
      },
    });

    throw error;
  }
}
  private async validateJobData(
    data: unknown,
  ): Promise<ExecuteCommandJobDto> {
    const dto = Object.assign(new ExecuteCommandJobDto(), data);
  
    await validateOrReject(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
  
    return dto;
  }
}
