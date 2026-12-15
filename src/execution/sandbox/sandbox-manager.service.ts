
import {
    Injectable,
    Logger,
    BadRequestException,
    InternalServerErrorException,
  } from '@nestjs/common';
  
  import {
    SandboxAdapter,
    SandboxCommandOptions,
    SandboxCommandResult,
    SandboxSession,
  } from './sandbox.interface';
  
  @Injectable()
  export class SandboxManagerService {
    private readonly logger = new Logger(SandboxManagerService.name);
  
    constructor(
      private readonly sandboxAdapter: SandboxAdapter,
    ) {}
  
    async createSession(attemptId: string): Promise<SandboxSession> {
      if (!attemptId?.trim()) {
        throw new BadRequestException('Attempt ID is required');
      }
  
      try {
        const session = await this.sandboxAdapter.createSession(attemptId);
  
        if (!session?.sandboxId?.trim()) {
          throw new Error('Sandbox adapter returned an invalid session');
        }
  
        this.logger.log(`Sandbox created for attempt ${attemptId}`);
  
        return session;
      } catch (error) {
        this.logger.error(
          `Failed to create sandbox for attempt ${attemptId}`,
          error instanceof Error ? error.stack : String(error),
        );
  
        throw error;
      }
    }
  
    async getSession(
      sandboxId: string,
    ): Promise<SandboxSession | null> {
      if (!sandboxId?.trim()) {
        throw new BadRequestException('Sandbox ID is required');
      }
  
      try {
        return await this.sandboxAdapter.getSession(sandboxId);
      } catch (error) {
        this.logger.error(
          `Failed to retrieve sandbox ${sandboxId}`,
          error instanceof Error ? error.stack : String(error),
        );
  
        throw new InternalServerErrorException(
          'Failed to retrieve sandbox session',
        );
      }
    }
  
    async executeCommand(
      sandboxId: string,
      command: string,
      options: SandboxCommandOptions,
    ): Promise<SandboxCommandResult> {
      if (!sandboxId?.trim()) {
        throw new BadRequestException('Sandbox ID is required');
      }
  
      if (!command?.trim()) {
        throw new BadRequestException('Command is required');
      }
  
      if (
        !options ||
        !Number.isInteger(options.timeoutMs) ||
        options.timeoutMs <= 0
      ) {
        throw new BadRequestException('A valid command timeout is required');
      }
  
      try {
        const result = await this.sandboxAdapter.executeCommand(
          sandboxId,
          command,
          options,
        );
  
        if (
          !result ||
          typeof result.stdout !== 'string' ||
          typeof result.stderr !== 'string' ||
          !Number.isInteger(result.exitCode)
        ) {
          throw new Error('Sandbox adapter returned an invalid command result');
        }
  
        return result;
      } catch (error) {
        this.logger.error(
          `Sandbox command execution failed for ${sandboxId}`,
          error instanceof Error ? error.stack : String(error),
        );
  
        throw error;
      }
    }
  
    async destroySession(sandboxId: string): Promise<void> {
      if (!sandboxId?.trim()) {
        throw new BadRequestException('Sandbox ID is required');
      }
  
      try {
        await this.sandboxAdapter.destroySession(sandboxId);
  
        this.logger.log(`Sandbox ${sandboxId} destroyed`);
      } catch (error) {
        this.logger.error(
          `Failed to destroy sandbox ${sandboxId}`,
          error instanceof Error ? error.stack : String(error),
        );
  
        throw error;
      }
    }
  }
  