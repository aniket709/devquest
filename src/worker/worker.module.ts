
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { PrismaModule } from '../prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { RedisLockService } from '../redis/redis-lock.service';
import { ExecutionModule } from '../execution/execution.module';
import { OutboxModule } from '../outbox/outbox.module';
import { EvaluationModule } from '../evaluation/evaluation.module';
import { WorkerHeartbeatService } from './worker-heartbeat.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    RedisModule,
    ExecutionModule,
    OutboxModule,
    EvaluationModule,
  ],
  providers: [
    {
      provide: 'EXECUTION_WORKER_HEARTBEAT',
      useFactory: (redisLockService: RedisLockService) =>
        new WorkerHeartbeatService(redisLockService, 'execution'),
      inject: [RedisLockService],
    },
    {
      provide: 'EVALUATION_WORKER_HEARTBEAT',
      useFactory: (redisLockService: RedisLockService) =>
        new WorkerHeartbeatService(redisLockService, 'evaluation'),
      inject: [RedisLockService],
    },
  ],
})
export class WorkerModule {}
