
import {
    Injectable,
    Logger,
    OnModuleDestroy,
  } from '@nestjs/common';
  import { ConfigService } from '@nestjs/config';
  import Redis from 'ioredis';
  import { randomUUID } from 'node:crypto';
  
  export interface AttemptLock {
    key: string;
    token: string;
  }
  
  @Injectable()
  export class RedisLockService implements OnModuleDestroy {
    private readonly logger = new Logger(RedisLockService.name);
    private readonly redis: Redis;
  
    private readonly keyPrefix = 'devquest:attempt-lock:';
  
    constructor(private readonly configService: ConfigService) {
      const host = this.configService.get<string>('REDIS_HOST', 'localhost');
      const port = Number(
        this.configService.get<string>('REDIS_PORT', '6379'),
      );
  
      if (!host?.trim()) {
        throw new Error('REDIS_HOST is not configured');
      }
  
      if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('REDIS_PORT must be a valid port number');
      }
  
      this.redis = new Redis({
        host,
        port,
        maxRetriesPerRequest: 1,
      });
  
      this.redis.on('error', (error) => {
        this.logger.error(`Redis lock connection error: ${error.message}`);
      });
    }
  
    /**
     * Acquires a distributed lock for one challenge attempt.
     * Returns null when another worker already owns the lock.
     */
    async acquire(
      attemptId: string,
      ttlMs = 30_000,
    ): Promise<AttemptLock | null> {
      this.validateAttemptId(attemptId);
      this.validateTtl(ttlMs);
  
      const key = `${this.keyPrefix}${attemptId}`;
      const token = randomUUID();
  
      const result = await this.redis.set(
        key,
        token,
        'PX',
        ttlMs,
        'NX',
      );
  
      if (result !== 'OK') {
        return null;
      }
  
      this.logger.debug(`Acquired execution lock for attempt ${attemptId}`);
  
      return { key, token };
    }
  
    /**
     * Extends the lock only when the current worker still owns it.
     */
    async renew(lock: AttemptLock, ttlMs = 30_000): Promise<boolean> {
      this.validateLock(lock);
      this.validateTtl(ttlMs);
  
      const script = `
        if redis.call('GET', KEYS[1]) == ARGV[1] then
          return redis.call('PEXPIRE', KEYS[1], ARGV[2])
        end
        return 0
      `;
  
      const result = await this.redis.eval(
        script,
        1,
        lock.key,
        lock.token,
        String(ttlMs),
      );
  
      return Number(result) === 1;
    }
  
    /**
     * Releases the lock only when the current worker owns it.
     */
    async release(lock: AttemptLock): Promise<boolean> {
      this.validateLock(lock);
  
      const script = `
        if redis.call('GET', KEYS[1]) == ARGV[1] then
          return redis.call('DEL', KEYS[1])
        end
        return 0
      `;
  
      const result = await this.redis.eval(
        script,
        1,
        lock.key,
        lock.token,
      );
  
      const released = Number(result) === 1;
  
      if (released) {
        this.logger.debug(`Released execution lock ${lock.key}`);
      }
  
      return released;
    }
  
    private validateAttemptId(attemptId: string): void {
      if (!attemptId?.trim()) {
        throw new Error('Attempt ID is required');
      }
    }
  
    private validateLock(lock: AttemptLock): void {
      if (!lock?.key?.trim() || !lock?.token?.trim()) {
        throw new Error('A valid lock handle is required');
      }
    }
  
    private validateTtl(ttlMs: number): void {
      if (!Number.isInteger(ttlMs) || ttlMs < 1_000) {
        throw new Error('Lock TTL must be an integer of at least 1000ms');
      }
    }
  
    async onModuleDestroy(): Promise<void> {
      if (this.redis.status !== 'end') {
        await this.redis.quit();
      }
    }
    getClient(): Redis {
      return this.redis;
    }
    async recordJobCompleted(workerName: string): Promise<void> {
      const key = `devquest:workers:${workerName}:activity`;
      const now = new Date().toISOString();
    
      await this.redis
        .multi()
        .hincrby(key, 'completed', 1)
        .hset(key, 'lastSuccessfulJobAt', now)
        .exec();
    }
    
    async recordJobFailed(workerName: string): Promise<void> {
      const key = `devquest:workers:${workerName}:activity`;
      const now = new Date().toISOString();
    
      await this.redis
        .multi()
        .hincrby(key, 'failed', 1)
        .hset(key, 'lastFailedJobAt', now)
        .exec();
    }
  }
  