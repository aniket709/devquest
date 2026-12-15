
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { ExecutionProcessor } from './execution.processor';
import { SandboxAdapter } from './sandbox/sandbox.interface';
import { SandboxManagerService } from './sandbox/sandbox-manager.service';
import { DockerSandboxAdapter } from './sandbox/docker-sandbox.adapter';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'challenge-execution',
    }),
  ],
  providers: [
    SandboxManagerService,
    DockerSandboxAdapter,
    ExecutionProcessor,
    {
      provide: SandboxAdapter,
      useExisting: DockerSandboxAdapter,
    },
  ],
  exports: [SandboxManagerService],
})
export class ExecutionModule {}
