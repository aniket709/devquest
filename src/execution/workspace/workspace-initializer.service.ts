
import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';

import { SandboxManagerService } from '../sandbox/sandbox-manager.service';
import { validateWorkspaceConfig } from './workspace-config.validator';

const MARKER_PATH = '/tmp/.devquest-workspace-initialized';
const INITIALIZATION_TIMEOUT_MS = 20_000;

@Injectable()
export class WorkspaceInitializerService {
  private readonly logger = new Logger(WorkspaceInitializerService.name);

  constructor(
    private readonly sandboxManager: SandboxManagerService,
  ) {}

  async initialize(
    sandboxId: string,
    rawConfig: unknown,
  ): Promise<void> {
    if (rawConfig === null || rawConfig === undefined) {
      return;
    }

    const config = validateWorkspaceConfig(rawConfig);

    const configHash = createHash('sha256')
      .update(JSON.stringify(config))
      .digest('hex');

    const markerResult = await this.sandboxManager.executeCommand(
      sandboxId,
      `if [ -f '${MARKER_PATH}' ]; then cat '${MARKER_PATH}'; else printf '__MISSING__'; fi`,
      { timeoutMs: INITIALIZATION_TIMEOUT_MS },
    );

    if (markerResult.exitCode !== 0) {
      throw new Error(
        `Could not inspect workspace initialization marker: ${markerResult.stderr}`,
      );
    }

    const marker = markerResult.stdout.trim();

    if (marker === configHash) {
      this.logger.log(`Workspace already initialized for sandbox ${sandboxId}`);
      return;
    }

    if (marker !== '__MISSING__') {
      throw new Error(
        `Workspace initialization marker mismatch for sandbox ${sandboxId}`,
      );
    }

    const commands: string[] = [];

    // Create directories and apply their permissions.
    for (const directory of config.directories) {
      const encodedPath = Buffer.from(directory.path, 'utf8').toString('base64');

      commands.push(
        `directory_path="$(printf '%s' '${encodedPath}' | base64 -d)"`,
        `mkdir -p -- "/workspace/$directory_path"`,
      );

      if (directory.permissions) {
        commands.push(
          `chmod ${directory.permissions} -- "/workspace/$directory_path"`,
        );
      }
    }

    // Create files and apply their permissions.
    for (const file of config.files) {
      const encodedPath = Buffer.from(file.path, 'utf8').toString('base64');
      const encodedContent = Buffer.from(file.content, 'utf8').toString('base64');

      commands.push(
        `file_path="$(printf '%s' '${encodedPath}' | base64 -d)"`,
        `file_target="/workspace/$file_path"`,
        'mkdir -p -- "$(dirname -- "$file_target")"',
        `printf '%s' '${encodedContent}' | base64 -d > "$file_target"`,
      );

      if (file.permissions) {
        commands.push(
          `chmod ${file.permissions} -- "$file_target"`,
        );
      }
    }

    // Write the initialization marker only after successful setup.
    commands.push(
      `printf '%s' '${configHash}' > '${MARKER_PATH}.tmp'`,
      `mv -f '${MARKER_PATH}.tmp' '${MARKER_PATH}'`,
    );

    const result = await this.sandboxManager.executeCommand(
      sandboxId,
      `set -e\n${commands.join('\n')}`,
      { timeoutMs: INITIALIZATION_TIMEOUT_MS },
    );

    if (result.exitCode !== 0) {
      throw new Error(
        `Workspace initialization failed: ${result.stderr || result.stdout}`,
      );
    }

    this.logger.log(`Workspace initialized for sandbox ${sandboxId}`);
  }
}
