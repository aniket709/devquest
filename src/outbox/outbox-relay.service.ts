
import {
    Injectable,
    Logger,
    OnModuleDestroy,
    OnModuleInit,
  } from '@nestjs/common';
  import { InjectQueue } from '@nestjs/bullmq';
  import { Queue } from 'bullmq';
  import { randomUUID } from 'node:crypto';
  
  import { PrismaService } from '../prisma/prisma.service';
  
  interface ClaimedOutboxEvent {
    id: string;
    eventType: string;
    aggregateId: string;
    payload: unknown;
    leaseToken: string;
  }
  
  @Injectable()
  export class OutboxRelayService
    implements OnModuleInit, OnModuleDestroy
  {
    private readonly logger = new Logger(OutboxRelayService.name);
  
    private readonly pollIntervalMs = 1000;
    private readonly batchSize = 20;
  
    private timer: ReturnType<typeof setInterval> | undefined;
    private activePoll: Promise<void> | null = null;
  
    constructor(
      private readonly prisma: PrismaService,
    
      @InjectQueue('challenge-execution')
      private readonly executionQueue: Queue,
    
      @InjectQueue('challenge-evaluation')
      private readonly evaluationQueue: Queue,
    ) {}
  
    onModuleInit() {
      this.timer = setInterval(() => {
        void this.poll();
      }, this.pollIntervalMs);
  
      this.logger.log('Outbox relay started');
  
      // Process pending events immediately on startup.
      void this.poll();
    }
  
    async onModuleDestroy(): Promise<void> {
      if (this.timer) {
        clearInterval(this.timer);
      }
  
      // Wait for the current polling cycle to finish before shutdown.
      if (this.activePoll) {
        await this.activePoll;
      }
  
      this.logger.log('Outbox relay stopped');
    }
  
    private async poll(): Promise<void> {
      if (this.activePoll) {
        return;
      }
  
      const task = this.runPoll();
      this.activePoll = task;
  
      try {
        await task;
      } finally {
        if (this.activePoll === task) {
          this.activePoll = null;
        }
      }
    }
  
    private async runPoll(): Promise<void> {
      try {
        const events = await this.claimEvents();
  
        // Process the claimed batch concurrently so leases don't
        // expire simply because earlier events took longer.
        await Promise.all(
          events.map((event) => this.processEvent(event)),
        );
      } catch (error) {
        this.logger.error(
          'Outbox polling failed',
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  
    private async claimEvents(): Promise<ClaimedOutboxEvent[]> {
      // A unique token identifies this claim operation.
      const leaseToken = randomUUID();
  
      return this.prisma.$queryRaw<ClaimedOutboxEvent[]>`
        WITH candidates AS (
          SELECT "id"
          FROM "OutboxEvent"
          WHERE
            (
              "status" = 'PENDING'
              AND "availableAt" <= NOW()
            )
            OR
            (
              "status" = 'PROCESSING'
              AND "lockedAt" <= NOW() - INTERVAL '2 minutes'
            )
          ORDER BY "createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${this.batchSize}
        )
        UPDATE "OutboxEvent" AS event
        SET
          "status" = 'PROCESSING',
          "lockedAt" = NOW(),
          "leaseToken" = ${leaseToken},
          "attempts" = event."attempts" + 1,
          "updatedAt" = NOW()
        FROM candidates
        WHERE event."id" = candidates."id"
        RETURNING
          event."id",
          event."eventType",
          event."aggregateId",
          event."payload",
          event."leaseToken"
      `;
    }
  
    private async processEvent(
      event: ClaimedOutboxEvent,
    ): Promise<void> {
      try {
        if (event.eventType === 'ATTEMPT_EVALUATION_QUEUED') {
          await this.publishEvaluationEvent(event);
          return;
        
        }
        if (event.eventType !== 'ATTEMPT_COMMAND_QUEUED') {
          throw new Error(`Unsupported outbox event: ${event.eventType}`);
        }
  
        const payload = event.payload as {
          executionId?: unknown;
          attemptId?: unknown;
        };
  
        if (
          typeof payload?.executionId !== 'string' ||
          typeof payload?.attemptId !== 'string'
        ) {
          throw new Error(`Invalid payload for outbox event ${event.id}`);
        }
  
        if (payload.attemptId !== event.aggregateId) {
          throw new Error(`Attempt ID mismatch in outbox event ${event.id}`);
        }
  
        const execution = await this.prisma.commandExecution.findUnique({
          where: {
            id: payload.executionId,
          },
          include: {
            attempt: {
              select: {
                userId: true,
                challengeId: true,
              },
            },
          },
        });
  
        if (!execution || execution.attemptId !== event.aggregateId) {
          throw new Error(
            `Command execution not found for outbox event ${event.id}`,
          );
        }
  
        // Do not dispatch commands that are already terminal.
        if (
          execution.status === 'COMPLETED' ||
          execution.status === 'FAILED'
        ) {
          await this.markProcessed(event.id, event.leaseToken);
          return;
        }
  
        await this.executionQueue.add(
          'execute-command',
          {
            executionId: execution.id,
            attemptId: execution.attemptId,
            userId: execution.attempt.userId,
            challengeId: execution.attempt.challengeId,
            sequence: execution.sequence,
            command: execution.command,
          },
          {
            // Reuse the command's deterministic job ID.
            jobId:
              execution.queueJobId ??
              `${execution.attemptId}-${execution.sequence}`,
  
            // Allow later commands to wait for earlier commands.
            attempts: 120,
            backoff: {
              type: 'fixed',
              delay: 1000,
            },
  
            removeOnComplete: 1000,
            removeOnFail: 5000,
          },
        );
  
        await this.markProcessed(event.id, event.leaseToken);
  
        this.logger.log(
          `Published execution ${execution.id} to BullMQ`,
        );
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
  
        this.logger.error(
          `Failed to process outbox event ${event.id}: ${message}`,
        );
  
        try {
          const result = await this.prisma.outboxEvent.updateMany({
            where: {
              id: event.id,
              leaseToken: event.leaseToken,
              status: 'PROCESSING',
            },
            data: {
              status: 'PENDING',
              lockedAt: null,
              leaseToken: null,
              availableAt: new Date(Date.now() + 5000),
              lastError: message,
            },
          });
  
          if (result.count === 0) {
            this.logger.warn(
              `Could not reset outbox event ${event.id}: lease ownership lost`,
            );
          }
        } catch (updateError) {
          this.logger.error(
            `Could not reset outbox event ${event.id}`,
            updateError instanceof Error
              ? updateError.stack
              : String(updateError),
          );
        }
      }
    }
  
    private async publishEvaluationEvent(
      event: ClaimedOutboxEvent,
    ): Promise<void> {
      const payload = event.payload as {
        attemptId?: unknown;
      };
    
      if (typeof payload?.attemptId !== 'string') {
        throw new Error(`Invalid evaluation payload for event ${event.id}`);
      }
    
      if (payload.attemptId !== event.aggregateId) {
        throw new Error(`Attempt ID mismatch in evaluation event ${event.id}`);
      }
    
      await this.evaluationQueue.add(
        'evaluate-attempt',
        {
          attemptId: payload.attemptId,
          eventId: event.id,
        },
        {
          jobId: `evaluation-${event.id}`,
          attempts: 5,
          backoff: {
            type: 'exponential',
            delay: 2000,
          },
          removeOnComplete: 1000,
          removeOnFail: 5000,
        },
      );
    
      await this.markProcessed(event.id, event.leaseToken);
    
      this.logger.log(
        `Published evaluation for attempt ${payload.attemptId} to BullMQ`,
      );
    }

    private async markProcessed(
      eventId: string,
      leaseToken: string,
    ): Promise<void> {
      const result = await this.prisma.outboxEvent.updateMany({
        where: {
          id: eventId,
          leaseToken,
          status: 'PROCESSING',
        },
        data: {
          status: 'PROCESSED',
          lockedAt: null,
          leaseToken: null,
          processedAt: new Date(),
          lastError: null,
        },
      });
  
      if (result.count === 0) {
        this.logger.warn(
          `Could not mark outbox event ${eventId} as processed: lease ownership lost`,
        );
      }
    }
  }
  