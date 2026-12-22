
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
    SandboxPathInspection,
    SandboxFileEntry,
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
    async inspectPath(
      sandboxId: string,
      relativePath: string,
    ): Promise<SandboxPathInspection> {
      if (!sandboxId?.trim()) {
        throw new BadRequestException('Sandbox ID is required');
      }
    
      if (
        !relativePath?.trim() ||
        relativePath.startsWith('/') ||
        relativePath.includes('\0')
      ) {
        throw new BadRequestException('A valid relative path is required');
      }
    
      const segments = relativePath.split('/');
    
      if (
        segments.some(
          (segment) =>
            segment === '..' ||
            segment === '.' ||
            segment === '',
        )
      ) {
        throw new BadRequestException('Invalid filesystem path');
      }
    
      try {
        const result = await this.sandboxAdapter.inspectPath(
          sandboxId,
          relativePath,
        );
    
        if (
          !result ||
          typeof result.exists !== 'boolean' ||
          ![
            'FILE',
            'DIRECTORY',
            'SYMLINK',
            'OTHER',
            'MISSING',
          ].includes(result.type)
        ) {
          throw new Error('Sandbox adapter returned an invalid inspection result');
        }
    
        return result;
      } catch (error) {
        this.logger.error(
          `Filesystem inspection failed for sandbox ${sandboxId}`,
          error instanceof Error ? error.stack : String(error),
        );
    
        throw error;
      }
    }

async listFiles(
  sandboxId: string,
  relativePath: string,
): Promise<SandboxFileEntry[]> {
  if (!sandboxId?.trim()) {
    throw new BadRequestException('Sandbox ID is required');
  }

  if (
    relativePath !== '.' &&
    (
      !relativePath?.trim() ||
      relativePath.startsWith('/') ||
      relativePath.includes('\0')
    )
  ) {
    throw new BadRequestException('A valid relative path is required');
  }

  if (
    relativePath !== '.' &&
    relativePath.split('/').some(
      (segment) =>
        segment === '..' ||
        segment === '.' ||
        segment === '',
    )
  ) {
    throw new BadRequestException('Invalid filesystem path');
  }

  try {
    const results = await this.sandboxAdapter.listFiles(
      sandboxId,
      relativePath,
    );

    if (!Array.isArray(results) || results.length > 1000) {
      throw new Error('Invalid filesystem listing result');
    }

    for (const entry of results) {
      if (
        !entry ||
        typeof entry.path !== 'string' ||
        !['FILE', 'DIRECTORY', 'SYMLINK', 'OTHER'].includes(entry.type) ||
        !Number.isSafeInteger(entry.size) ||
        !Number.isSafeInteger(entry.modifiedAtMs) ||
        !Number.isSafeInteger(entry.inode) ||
        typeof entry.permissions !== 'string' ||
        !(
          entry.linkTarget === null ||
          typeof entry.linkTarget === 'string'
        )
      ) {
        throw new Error('Sandbox adapter returned invalid file metadata');
      }
    }

    return results;
  } catch (error) {
    this.logger.error(
      `Recursive filesystem inspection failed for sandbox ${sandboxId}`,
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
  