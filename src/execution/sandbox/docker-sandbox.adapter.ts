
import {
    Injectable,
    Logger,
    InternalServerErrorException,
  } from '@nestjs/common';
  import Docker = require('dockerode');
  import { createHash } from 'crypto';
  import { PassThrough, Writable } from 'stream';
  
  import {
    SandboxAdapter,
    SandboxCommandOptions,
    SandboxCommandResult,
    SandboxSession,
  } from './sandbox.interface';
  
  @Injectable()
  export class DockerSandboxAdapter extends SandboxAdapter {
    private readonly logger = new Logger(DockerSandboxAdapter.name);
  
    private readonly docker = new Docker({
      socketPath: process.env.DOCKER_SOCKET || '/var/run/docker.sock',
    });
  
    private readonly image =
      process.env.SANDBOX_IMAGE || 'devquest-sandbox:local';
  
    private readonly memoryLimit = 256 * 1024 * 1024;
    private readonly nanoCpus = 500_000_000;
    private readonly pidsLimit = 64;
    private readonly maxOutputBytes = 1024 * 1024;
  
    private containerName(attemptId: string): string {
      const hash = createHash('sha256')
        .update(attemptId)
        .digest('hex')
        .slice(0, 32);
  
      return `devquest-attempt-${hash}`;
    }
  
    async createSession(attemptId: string): Promise<SandboxSession> {
      if (!attemptId?.trim()) {
        throw new Error('Attempt ID is required');
      }
  
      const name = this.containerName(attemptId);
  
      // Recover an existing container instead of creating a duplicate.
      try {
        const existing = this.docker.getContainer(name);
        const info = await existing.inspect();
  
        if (
          info.Config.Labels?.['devquest.managed'] !== 'true' ||
          info.Config.Labels?.['devquest.attemptId'] !== attemptId
        ) {
          throw new Error('Existing container has unexpected labels');
        }
  
        if (!info.State.Running) {
          throw new Error(
            `Existing sandbox container ${name} is not running`,
          );
        }
  
        this.logger.log(`Recovered sandbox container ${info.Id}`);
  
        return { sandboxId: info.Id };
      } catch (error) {
        if ((error as { statusCode?: number }).statusCode !== 404) {
          throw error;
        }
      }
  
      const container = await this.docker.createContainer({
        Image: this.image,
        name,
        User: '10001:10001',
        WorkingDir: '/workspace',
        Cmd: ['sleep', 'infinity'],
        Labels: {
          'devquest.managed': 'true',
          'devquest.attemptId': attemptId,
        },
        HostConfig: {
          NetworkMode: 'none',
          Memory: this.memoryLimit,
          NanoCpus: this.nanoCpus,
          PidsLimit: this.pidsLimit,
          ReadonlyRootfs: true,
          CapDrop: ['ALL'],
          SecurityOpt: [
            'seccomp=builtin',
            'no-new-privileges:true',
          ],
          Tmpfs: {
            '/tmp': 'rw,nosuid,nodev,size=16m,mode=1777',
            '/workspace':
              'rw,nosuid,nodev,size=64m,uid=10001,gid=10001,mode=0755',
          },
          RestartPolicy: {
            Name: 'no',
          },
        },
      });
  
      try {
        await container.start();
  
        this.logger.log(
          `Created Docker sandbox ${container.id} for attempt ${attemptId}`,
        );
  
        return { sandboxId: container.id };
      } catch (error) {
        await container.remove({ force: true }).catch(() => undefined);
        throw error;
      }
    }
  
    async getSession(
      sandboxId: string,
    ): Promise<SandboxSession | null> {
      try {
        const container = this.docker.getContainer(sandboxId);
        const info = await container.inspect();
  
        if (
          info.Config.Labels?.['devquest.managed'] !== 'true' ||
          !info.State.Running
        ) {
          return null;
        }
  
        return { sandboxId: info.Id };
      } catch (error) {
        if ((error as { statusCode?: number }).statusCode === 404) {
          return null;
        }
  
        throw error;
      }
    }
  
    async executeCommand(
      sandboxId: string,
      command: string,
      options: SandboxCommandOptions,
    ): Promise<SandboxCommandResult> {
      if (!command?.trim()) {
        throw new Error('Command is required');
      }
  
      if (
        !Number.isInteger(options?.timeoutMs) ||
        options.timeoutMs <= 0 ||
        options.timeoutMs > 60_000
      ) {
        throw new Error('Command timeout must be between 1 and 60000 ms');
      }
  
      const container = this.docker.getContainer(sandboxId);
      const session = await this.getSession(sandboxId);
  
      if (!session) {
        throw new Error(`Sandbox ${sandboxId} is not running`);
      }
  
      // Base64 prevents the submitted command from being interpolated
      // directly into the wrapper shell script.
      const encodedCommand = Buffer.from(command, 'utf8').toString('base64');
      const timeoutSeconds = (options.timeoutMs / 1000).toFixed(3);
  
      const script = [
        'state_file=/tmp/.devquest-cwd',
        'current_dir=/workspace',
        'if [ -f "$state_file" ]; then IFS= read -r current_dir < "$state_file"; fi',
        'if [ ! -d "$current_dir" ]; then current_dir=/workspace; fi',
        'cd "$current_dir" || exit 125',
        `command_text="$(printf '%s' '${encodedCommand}' | base64 -d)"`,
        'trap \'pwd > "$state_file"\' EXIT',
        'eval "$command_text"',
      ].join('\n');
  
      const exec = await container.exec({
        Cmd: [
          'timeout',
          '--signal=TERM',
          '--kill-after=2s',
          `${timeoutSeconds}s`,
          '/bin/bash',
          '--noprofile',
          '--norc',
          '-c',
          script,
        ],
        User: '10001:10001',
        WorkingDir: '/workspace',
        AttachStdout: true,
        AttachStderr: true,
        AttachStdin: false,
        Tty: false,
      });
  
      const stdout = new PassThrough();
      const stderr = new PassThrough();
  
      let stdoutBytes = 0;
      let stderrBytes = 0;
      let stdoutTruncated = false;
      let stderrTruncated = false;
  
      const collect = (
        target: 'stdout' | 'stderr',
      ): Writable =>
        new Writable({
          write: (chunk: Buffer, _encoding, callback) => {
            const isStdout = target === 'stdout';
            const currentBytes = isStdout ? stdoutBytes : stderrBytes;
            const remaining = Math.max(
              0,
              this.maxOutputBytes - currentBytes,
            );
  
            const accepted = chunk.subarray(0, remaining);
  
            if (isStdout) {
              stdoutBytes += accepted.length;
              if (accepted.length < chunk.length) stdoutTruncated = true;
            } else {
              stderrBytes += accepted.length;
              if (accepted.length < chunk.length) stderrTruncated = true;
            }
  
            if (accepted.length > 0) {
              (isStdout ? stdout : stderr).write(accepted);
            }
  
            callback();
          },
          final: (callback) => {
            (target === 'stdout' ? stdout : stderr).end();
            callback();
          },
        });
  
      const stdoutCollector = collect('stdout');
      const stderrCollector = collect('stderr');
  
      const stream = await exec.start({
        hijack: true,
        stdin: false,
      });
  
      await new Promise<void>((resolve, reject) => {
        stream.on('error', reject);
        stream.on('end', resolve);
  
        this.docker.modem.demuxStream(
          stream,
          stdoutCollector,
          stderrCollector,
        );
      });
  
      const inspection = await exec.inspect();
  
      let stdoutText = stdout.read()?.toString('utf8') ?? '';
      let stderrText = stderr.read()?.toString('utf8') ?? '';
  
      if (stdoutTruncated) {
        stdoutText += '\n[stdout truncated: output limit reached]';
      }
  
      if (stderrTruncated) {
        stderrText += '\n[stderr truncated: output limit reached]';
      }
  
      const exitCode = inspection.ExitCode ?? 1;
  
      if (exitCode === 124 || exitCode === 137) {
        stderrText += '\nCommand timed out.';
      }
  
      return {
        stdout: stdoutText,
        stderr: stderrText,
        exitCode,
      };
    }
  
    async destroySession(sandboxId: string): Promise<void> {
      try {
        const container = this.docker.getContainer(sandboxId);
  
        await container.remove({
          force: true,
          v: true,
        });
  
        this.logger.log(`Destroyed sandbox ${sandboxId}`);
      } catch (error) {
        if ((error as { statusCode?: number }).statusCode === 404) {
          return;
        }
  
        this.logger.error(
          `Failed to destroy sandbox ${sandboxId}`,
          error instanceof Error ? error.stack : String(error),
        );
  
        throw new InternalServerErrorException(
          'Failed to destroy sandbox',
        );
      }
    }
  }
  