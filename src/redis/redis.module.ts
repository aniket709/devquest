
import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';

import { RedisLockService } from './redis-lock.service';

@Global()
@Module({
  imports: [
    ConfigModule,

    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const host = configService.get<string>('REDIS_HOST', 'localhost');
        const port = Number(
          configService.get<string>('REDIS_PORT', '6379'),
        );

        if (!host?.trim()) {
          throw new Error('REDIS_HOST is not configured');
        }

        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          throw new Error('REDIS_PORT must be a valid port number');
        }

        return {
          connection: {
            host,
            port,
          },
        };
      },
    }),
  ],
  providers: [RedisLockService],
  exports: [BullModule, RedisLockService],
})
export class RedisModule {}
