
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { ExecutionProcessor } from './execution.processor';
import { SandboxAdapter } from './sandbox/sandbox.interface';
import { SandboxManagerService } from './sandbox/sandbox-manager.service';
import { DockerSandboxAdapter } from './sandbox/docker-sandbox.adapter';
import { WorkspaceInitializerService } from './workspace/workspace-initializer.service';
import { DockerSandboxModule } from './sandbox/docker-sandbox.module';
import { RedisLockService } from '../redis/redis-lock.service';
import { WorkerHeartbeatService } from '../worker/worker-heartbeat.service';


@Module({
  imports: [
    BullModule.registerQueue({
      name: 'challenge-execution',
    }),
    DockerSandboxModule
  ],
  providers: [
    SandboxManagerService,
    // DockerSandboxAdapter,
    ExecutionProcessor,
    WorkspaceInitializerService,
    {
      provide: SandboxAdapter,
      useExisting: DockerSandboxAdapter,
    },

    {
      provide: 'EXECUTION_WORKER_HEARTBEAT',
      useFactory: (redisLockService: RedisLockService) =>
        new WorkerHeartbeatService(redisLockService, 'execution'),
      inject: [RedisLockService],
    },
  ],
  exports: [SandboxManagerService],
})
export class ExecutionModule {}
