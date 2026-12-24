import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { ExecutionModule } from '../execution/execution.module';

import { LinuxFilesystemEvaluator } from './evaluators/linux-filesystem.evaluator';
import { LinuxCommandOutputEvaluator } from './evaluators/linux-command-output.evaluator';

import { EvaluationProcessor } from './evaluation.processor';
import { LinuxArchiveEvaluator } from './evaluators/linux-archive.evaluator';
import { LinuxProcessEvaluator } from './evaluators/linux-process.evaluator';
import { RedisLockService } from '../redis/redis-lock.service';
import { WorkerHeartbeatService } from '../worker/worker-heartbeat.service';

import {
  CHALLENGE_EVALUATORS,
  EvaluationRegistry,
} from './evaluation.registry';

@Module({
  imports: [
    ExecutionModule,
    BullModule.registerQueue({
      name: 'challenge-evaluation',
    }),
    
  ],

  providers: [
    LinuxFilesystemEvaluator,
    LinuxCommandOutputEvaluator,
    LinuxArchiveEvaluator,
    LinuxProcessEvaluator,
    {
      provide: CHALLENGE_EVALUATORS,
      useFactory: (
        filesystemEvaluator: LinuxFilesystemEvaluator,
        commandOutputEvaluator: LinuxCommandOutputEvaluator,
        archiveEvaluator: LinuxArchiveEvaluator,
        processEvaluator: LinuxProcessEvaluator,
      ) => [
        filesystemEvaluator,
        commandOutputEvaluator,
        archiveEvaluator,
        processEvaluator
      ],
      inject: [
        LinuxFilesystemEvaluator,
        LinuxCommandOutputEvaluator,
        LinuxArchiveEvaluator,
        LinuxProcessEvaluator,
      ],
    },

    EvaluationRegistry,
    EvaluationProcessor,
  ],

  exports: [
    LinuxFilesystemEvaluator,
    LinuxCommandOutputEvaluator,
    EvaluationRegistry,
    LinuxArchiveEvaluator,
    LinuxProcessEvaluator
  ],
})
export class EvaluationModule {}