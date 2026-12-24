
import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'crypto';

import { SandboxManagerService } from '../sandbox/sandbox-manager.service';
import { validateWorkspaceConfig } from './workspace-config.validator';
import { WorkspaceProcessType } from './workspace.types';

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


    // Start challenge-specific background processes.
    for (const process of config.processes ?? []) {
      switch (process.type) {
        case WorkspaceProcessType.NAMED_SLEEP: {
          const name = process.name!;
          const encodedName = Buffer.from(name, 'utf8').toString('base64');
        
          commands.push(
            `process_name="$(printf '%s' '${encodedName}' | base64 -d)"`,
            '/usr/local/bin/devquest-named-process "$process_name" </dev/null >/dev/null 2>&1 &',
            'process_pid=$!',
            'process_started=0',
            'for attempt in $(seq 1 20); do',
            '  if [ "$(ps -o comm= -p "$process_pid" 2>/dev/null | tr -d " ")" = "$process_name" ]; then process_started=1; break; fi',
            '  sleep 0.1',
            'done',
            'if [ "$process_started" -ne 1 ]; then echo "Named process failed to start"; exit 1; fi',
          );
        
          break;
        }

        case WorkspaceProcessType.PID_SLEEP: {
          const encodedPath = Buffer.from(
            process.pidFile!,
            'utf8',
          ).toString('base64');

          commands.push(
            `pid_file="$(printf '%s' '${encodedPath}' | base64 -d)"`,
            'pid_target="/workspace/$pid_file"',
            'mkdir -p -- "$(dirname -- "$pid_target")"',
            'sleep 86400 </dev/null >/dev/null 2>&1 &',
            'process_pid=$!',
            'printf "%s\\n" "$process_pid" > "$pid_target"',
            'if ! kill -0 "$process_pid" 2>/dev/null; then echo "PID process failed to start"; exit 1; fi',
          );

          break;
        }

        case WorkspaceProcessType.TCP_LISTENER: {
          const port = process.port!;

          commands.push(
            `nc -l ${port} </dev/null >/dev/null 2>&1 &`,
            'listener_started=0',
            'for attempt in $(seq 1 20); do',
            `  if ss -ltnH | awk '$4 ~ /:${port}$/ { found=1 } END { exit !found }'; then listener_started=1; break; fi`,
            '  sleep 0.1',
            'done',
            'if [ "$listener_started" -ne 1 ]; then echo "TCP listener failed to start"; exit 1; fi',
          );

          break;
        }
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
