import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { DockerSandboxModule } from '../../execution/sandbox/docker-sandbox.module';
import { InfrastructureController } from './infrastructure.controller';
import { InfrastructureService } from './infrastructure.service';

@Module({
  imports: [
    BullModule.registerQueue(
        { name: 'challenge-execution' },
        { name: 'challenge-evaluation' },
      ),
    DockerSandboxModule,
  ],
  controllers: [InfrastructureController],
  providers: [InfrastructureService],
  exports: [InfrastructureService],
})
export class InfrastructureModule {}