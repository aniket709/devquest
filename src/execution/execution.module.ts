
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { ExecutionProcessor } from './execution.processor';
import { SandboxAdapter } from './sandbox/sandbox.interface';
import { SandboxManagerService } from './sandbox/sandbox-manager.service';
import { DockerSandboxAdapter } from './sandbox/docker-sandbox.adapter';
import { WorkspaceInitializerService } from './workspace/workspace-initializer.service';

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
    WorkspaceInitializerService,
    {
      provide: SandboxAdapter,
      useExisting: DockerSandboxAdapter,
    },
  ],
  exports: [SandboxManagerService],
})
export class ExecutionModule {}
