
import { Injectable, Logger } from '@nestjs/common';

import {
  SandboxAdapter,
  SandboxCommandOptions,
  SandboxCommandResult,
  SandboxSession,
  SandboxPathInspection,
  SandboxFileEntry,
} from './sandbox.interface';

@Injectable()
export class MockSandboxAdapter extends SandboxAdapter {
  private readonly logger = new Logger(MockSandboxAdapter.name);

  private readonly sessions = new Map<string, string>();

  async createSession(attemptId: string): Promise<SandboxSession> {
    const sandboxId = `mock-${attemptId}`;

    if (this.sessions.has(sandboxId)) {
      throw new Error(`Sandbox already exists for attempt ${attemptId}`);
    }

    this.sessions.set(sandboxId, attemptId);

    this.logger.log(`Mock sandbox created: ${sandboxId}`);

    return { sandboxId };
  }

  async getSession(sandboxId: string): Promise<SandboxSession | null> {
    if (!this.sessions.has(sandboxId)) {
      return null;
    }

    return { sandboxId };
  }

  async executeCommand(
    sandboxId: string,
    command: string,
    options: SandboxCommandOptions,
  ): Promise<SandboxCommandResult> {
    if (!this.sessions.has(sandboxId)) {
      throw new Error(`Sandbox ${sandboxId} does not exist`);
    }

    if (!Number.isInteger(options.timeoutMs) || options.timeoutMs <= 0) {
      throw new Error('A valid command timeout is required');
    }

    this.logger.log(`Mock execution in ${sandboxId}: ${command}`);

    return {
      stdout: `Mock execution successful: ${command}`,
      stderr: '',
      exitCode: 0,
    };
  }

  async inspectPath(
    sandboxId: string,
    relativePath: string,
  ): Promise<SandboxPathInspection> {
    if (!this.sessions.has(sandboxId)) {
      throw new Error(`Sandbox ${sandboxId} does not exist`);
    }
  
    if (!relativePath?.trim() || relativePath.startsWith('/')) {
      throw new Error('A valid relative path is required');
    }
  
    const segments = relativePath.split('/');
  
    if (segments.some((segment) => segment === '..' || segment === '')) {
      throw new Error('Invalid path');
    }
  
    return {
      exists: false,
      type: 'MISSING',
      size: null,
      permissions: null,
      content: null,
      linkTarget: null,
    };
  }
  
  async listFiles(
    sandboxId: string,
    relativePath: string,
  ): Promise<SandboxFileEntry[]> {
    if (!this.sessions.has(sandboxId)) {
      throw new Error(`Sandbox ${sandboxId} does not exist`);
    }
  
    if (
      relativePath !== '.' &&
      (
        !relativePath?.trim() ||
        relativePath.startsWith('/') ||
        relativePath.includes('\0')
      )
    ) {
      throw new Error('A valid relative path is required');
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
      throw new Error('Invalid path');
    }
  
    return [];
  }
  async destroySession(sandboxId: string): Promise<void> {
    if (!this.sessions.has(sandboxId)) {
      throw new Error(`Sandbox ${sandboxId} does not exist`);
    }

    this.sessions.delete(sandboxId);

    this.logger.log(`Mock sandbox destroyed: ${sandboxId}`);
  }
}
