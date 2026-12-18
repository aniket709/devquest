
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { ExecutionModule } from '../execution/execution.module';
import { LinuxFilesystemEvaluator } from './evaluators/linux-filesystem.evaluator';
import { EvaluationProcessor } from './evaluation.processor';

@Module({
  imports: [
    ExecutionModule,
    BullModule.registerQueue({
      name: 'challenge-evaluation',
    }),
  ],
  providers: [
    LinuxFilesystemEvaluator,
    EvaluationProcessor,
  ],
  exports: [LinuxFilesystemEvaluator],
})
export class EvaluationModule {}
