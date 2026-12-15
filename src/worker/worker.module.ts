import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { PrismaModule } from '../prisma/prisma.module'
import { RedisModule } from '../redis/redis.module';
import { ExecutionModule } from '../execution/execution.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
    RedisModule,
    ExecutionModule,
  ],
})
export class WorkerModule {}