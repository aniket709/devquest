
import { Injectable, Logger } from '@nestjs/common';

import {
  SandboxAdapter,
  SandboxCommandOptions,
  SandboxCommandResult,
  SandboxSession,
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

  async destroySession(sandboxId: string): Promise<void> {
    if (!this.sessions.has(sandboxId)) {
      throw new Error(`Sandbox ${sandboxId} does not exist`);
    }

    this.sessions.delete(sandboxId);

    this.logger.log(`Mock sandbox destroyed: ${sandboxId}`);
  }
}
