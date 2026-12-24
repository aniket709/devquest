import {
    Injectable,
    Logger,
    OnModuleDestroy,
    OnModuleInit,
  } from '@nestjs/common';
  import { RedisLockService } from '../redis/redis-lock.service';
  
  @Injectable()
  export class WorkerHeartbeatService
    implements OnModuleInit, OnModuleDestroy
  {
    private readonly logger = new Logger(WorkerHeartbeatService.name);
  
    private readonly heartbeatIntervalMs = 10_000;
    private readonly heartbeatTtlSeconds = 30;
  
    private timer: NodeJS.Timeout | undefined;
  
    constructor(
      private readonly redisLockService: RedisLockService,
      private readonly workerName: string,
    ) {}
  
    async onModuleInit(): Promise<void> {
      await this.sendHeartbeat();
  
      this.timer = setInterval(() => {
        void this.sendHeartbeat();
      }, this.heartbeatIntervalMs);
  
      this.logger.log(`${this.workerName} heartbeat reporting started`);
    }
  
    onModuleDestroy(): void {
      if (this.timer) {
        clearInterval(this.timer);
      }
    }
  
    private async sendHeartbeat(): Promise<void> {
      try {
        const heartbeat = {
          workerName: this.workerName,
          pid: process.pid,
          lastHeartbeatAt: new Date().toISOString(),
        };
  
        await this.redisLockService.getClient().set(
          `devquest:workers:${this.workerName}:heartbeat`,
          JSON.stringify(heartbeat),
          'EX',
          this.heartbeatTtlSeconds,
        );
      } catch (error) {
        this.logger.error(
          `Failed to report ${this.workerName} heartbeat`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }