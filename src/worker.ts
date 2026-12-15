
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { WorkerModule } from './worker/worker.module';

async function bootstrap(): Promise<void> {
  const logger = new Logger('DevQuestWorker');

  const app = await NestFactory.createApplicationContext(WorkerModule, {
    logger: ['error', 'warn', 'log', 'debug'],
  });

  app.enableShutdownHooks();

  logger.log('DevQuest execution worker started');
}

bootstrap().catch((error: unknown) => {
  console.error('Failed to start DevQuest worker:', error);
  process.exit(1);
});
