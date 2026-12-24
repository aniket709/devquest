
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
    SandboxPathInspection,
    SandboxFileEntry,
  } from './sandbox.interface';
  
  export interface DockerManagedContainerMetric {
    id: string;
    name: string;
    state: string;
    status: string;
    attemptId: string | null;
    memoryUsageBytes: number | null;
    memoryLimitBytes: number | null;
    memoryPercent: number | null;
    cpuPercent: number | null;
  }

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

  async getManagedContainerMetrics(): Promise<
  DockerManagedContainerMetric[]
> {
  const containers = await this.docker.listContainers({
    all: true,
    filters: {
      label: ['devquest.managed=true'],
    },
  });

  return Promise.all(
    containers.map(async (containerInfo) => {
      const metric: DockerManagedContainerMetric = {
        id: containerInfo.Id,
        name: (containerInfo.Names[0] ?? '').replace(/^\//, ''),
        state: containerInfo.State,
        status: containerInfo.Status,
        attemptId:
          containerInfo.Labels?.['devquest.attemptId'] ?? null,
        memoryUsageBytes: null,
        memoryLimitBytes: null,
        memoryPercent: null,
        cpuPercent: null,
      };

      // Stopped containers have no live resource stats.
      if (containerInfo.State !== 'running') {
        return metric;
      }

      try {
        const stats = (await this.docker
          .getContainer(containerInfo.Id)
          .stats({ stream: false })) as any;

        const memoryUsage = Number(stats.memory_stats?.usage ?? 0);
        const memoryLimit = Number(stats.memory_stats?.limit ?? 0);

        metric.memoryUsageBytes = memoryUsage;
        metric.memoryLimitBytes = memoryLimit;
        metric.memoryPercent =
          memoryLimit > 0 ? (memoryUsage / memoryLimit) * 100 : null;

        const cpuUsage = Number(
          stats.cpu_stats?.cpu_usage?.total_usage ?? 0,
        );
        const previousCpuUsage = Number(
          stats.precpu_stats?.cpu_usage?.total_usage ?? 0,
        );
        const systemUsage = Number(
          stats.cpu_stats?.system_cpu_usage ?? 0,
        );
        const previousSystemUsage = Number(
          stats.precpu_stats?.system_cpu_usage ?? 0,
        );

        const cpuDelta = cpuUsage - previousCpuUsage;
        const systemDelta = systemUsage - previousSystemUsage;

        const onlineCpus =
          Number(stats.cpu_stats?.online_cpus) ||
          stats.cpu_stats?.cpu_usage?.percpu_usage?.length ||
          1;

        if (cpuDelta >= 0 && systemDelta > 0) {
          metric.cpuPercent =
            (cpuDelta / systemDelta) * onlineCpus * 100;
        }
      } catch {
        // Preserve the container entry if Docker cannot provide its stats.
      }

      return metric;
    }),
  );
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


    async inspectPath(
      sandboxId: string,
      relativePath: string,
    ): Promise<SandboxPathInspection> {
      if (!sandboxId?.trim()) {
        throw new Error('Sandbox ID is required');
      }
    
      if (
        !relativePath?.trim() ||
        relativePath.startsWith('/') ||
        relativePath.includes('\0')
      ) {
        throw new Error('A valid relative path is required');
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
        throw new Error('Invalid filesystem path');
      }
    
      const session = await this.getSession(sandboxId);
    
      if (!session) {
        throw new Error(`Sandbox ${sandboxId} is not running`);
      }
    
      const container = this.docker.getContainer(sandboxId);
    
      const inspectionScript = String.raw`
    set -eu
    
    root="/workspace"
state_file="/tmp/.devquest-cwd"

current_dir="$root"

if [ -f "$state_file" ]; then
  IFS= read -r current_dir < "$state_file" || true
fi

current_dir=$(realpath -e -- "$current_dir")

case "$current_dir/" in
  "$root/"*) ;;
  *)
    echo "Current directory escapes workspace" >&2
    exit 1
    ;;
esac

relative_path="$1"
path="$current_dir/$relative_path"

    
    # Resolve the parent directory and prevent traversal outside workspace.
    parent=$(realpath -e -- "$(dirname -- "$path")" 2>/dev/null) || {
      printf '%s\n' '{"exists":false,"type":"MISSING","size":null,"permissions":null,"content":null,"linkTarget":null}'
      exit 0
    }
    
    case "$parent/" in
      "$root/"*) ;;
      *)
        echo "Path escapes workspace" >&2
        exit 1
        ;;
    esac
    
    # Missing paths return a consistent response.
    if [ ! -e "$path" ] && [ ! -L "$path" ]; then
      printf '%s\n' '{"exists":false,"type":"MISSING","size":null,"permissions":null,"content":null,"linkTarget":null}'
      exit 0
    fi
    
    # Detect symbolic links without following them.
    if [ -L "$path" ]; then
      link_target=$(readlink -- "$path")
    
      resolved=$(realpath -e -- "$path" 2>/dev/null) || {
        echo "Broken symbolic link" >&2
        exit 1
      }
    
      case "$resolved" in
        "$root"/*|"$root") ;;
        *)
          echo "Symbolic link escapes workspace" >&2
          exit 1
          ;;
      esac
    
    file_type="SYMLINK"
size=$(stat -c '%s' -- "$path")
permissions=$(stat -c '%a' -- "$path")
link_target_base64=$(printf '%s' "$link_target" | base64 -w 0)
    
    elif [ -d "$path" ]; then
      file_type="DIRECTORY"
      size=$(stat -c '%s' -- "$path")
      permissions=$(stat -c '%a' -- "$path")
      link_target=""
    
      printf '{"exists":true,"type":"%s","size":%s,"permissions":"%s","content":null,"linkTarget":null}\n' \
        "$file_type" "$size" "$permissions"
      exit 0
    
    elif [ -f "$path" ]; then
      file_type="FILE"
      size=$(stat -c '%s' -- "$path")
      permissions=$(stat -c '%a' -- "$path")
      link_target=""
    
      if [ "$size" -le 65536 ]; then
        content=$(base64 -w 0 -- "$path")
        printf '{"exists":true,"type":"FILE","size":%s,"permissions":"%s","contentBase64":"%s","linkTarget":null}\n' \
          "$size" "$permissions" "$content"
        exit 0
      fi
    
      printf '{"exists":true,"type":"FILE","size":%s,"permissions":"%s","content":null,"linkTarget":null}\n' \
        "$size" "$permissions"
      exit 0
    
    else
      file_type="OTHER"
      size=$(stat -c '%s' -- "$path")
      permissions=$(stat -c '%a' -- "$path")
      link_target=""
    fi
    
    if [ "$file_type" = "SYMLINK" ]; then
  printf '{"exists":true,"type":"SYMLINK","size":%s,"permissions":"%s","content":null,"linkTargetBase64":"%s"}\n' \
    "$size" "$permissions" "$link_target_base64"
else
  printf '{"exists":true,"type":"%s","size":%s,"permissions":"%s","content":null,"linkTarget":null}\n' \
    "$file_type" "$size" "$permissions"
fi
    `;
    
      const exec = await container.exec({
        Cmd: [
          'timeout',
          '5s',
          'bash',
          '-c',
          inspectionScript,
          'inspect',
          relativePath,
        ],
        User: '10001:10001',
        WorkingDir: '/workspace',
        AttachStdout: true,
        AttachStderr: true,
        AttachStdin: false,
        Tty: false,
      });
    
      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
    
      const stdoutCollector = new Writable({
        write: (chunk: Buffer, _encoding, callback) => {
          stdoutChunks.push(Buffer.from(chunk));
          callback();
        },
      });
    
      const stderrCollector = new Writable({
        write: (chunk: Buffer, _encoding, callback) => {
          stderrChunks.push(Buffer.from(chunk));
          callback();
        },
      });
    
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
    
      const stdout = Buffer.concat(stdoutChunks).toString('utf8');
      const stderr = Buffer.concat(stderrChunks).toString('utf8');
    
      if (inspection.ExitCode !== 0) {
        throw new Error(
          `Filesystem inspection failed: ${stderr || 'Unknown error'}`,
        );
      }
    
      let result: SandboxPathInspection;
    
      try {
        const parsed = JSON.parse(stdout);
    
        // Decode file content returned as Base64.
        if (parsed.contentBase64 !== undefined) {
          parsed.content = Buffer.from(
            parsed.contentBase64,
            'base64',
          ).toString('utf8');
    
          delete parsed.contentBase64;
        }

        if (parsed.linkTargetBase64 !== undefined) {
          parsed.linkTarget = Buffer.from(
            parsed.linkTargetBase64,
            'base64',
          ).toString('utf8');
        
          delete parsed.linkTargetBase64;
        }
    
        result = parsed as SandboxPathInspection;
      } catch {
        throw new Error('Invalid filesystem inspection response');
      }
    
      if (
        typeof result.exists !== 'boolean' ||
        ![
          'FILE',
          'DIRECTORY',
          'SYMLINK',
          'OTHER',
          'MISSING',
        ].includes(result.type)
      ) {
        throw new Error('Sandbox returned an invalid inspection result');
      }
    
      return result;
    }
    
   
async listFiles(
  sandboxId: string,
  relativePath: string,
): Promise<SandboxFileEntry[]> {
  if (!sandboxId?.trim()) {
    throw new Error('Sandbox ID is required');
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
    throw new Error('Invalid filesystem path');
  }

  const session = await this.getSession(sandboxId);

  if (!session) {
    throw new Error(`Sandbox ${sandboxId} is not running`);
  }

  const container = this.docker.getContainer(sandboxId);

  const inspectionScript = String.raw`
set -euo pipefail

workspace="/workspace"
state_file="/tmp/.devquest-cwd"

current_dir="$workspace"

if [ -f "$state_file" ]; then
  IFS= read -r current_dir < "$state_file" || true
fi

current_dir=$(realpath -e -- "$current_dir")

case "$current_dir/" in
  "$workspace/"*) ;;
  *)
    echo "Current directory escapes workspace" >&2
    exit 1
    ;;
esac

relative_path="$1"

if [ "$relative_path" = "." ]; then
  target="$current_dir"
else
  target=$(realpath -e -- "$current_dir/$relative_path")
fi

case "$target/" in
  "$workspace/"*) ;;
  *)
    echo "Inspection path escapes workspace" >&2
    exit 1
    ;;
esac

if [ ! -d "$target" ]; then
  echo "Inspection target is not a directory" >&2
  exit 1
fi

# Do not follow symbolic links during recursive traversal.
# Maximum depth: 20.
# Maximum entries: 1000.

entry_count=0

find "$target" \
  -mindepth 1 \
  -maxdepth 20 \
  -print0 |
while IFS= read -r -d '' entry; do

  entry_count=$((entry_count + 1))

  if [ "$entry_count" -gt 1000 ]; then
    echo "Filesystem inspection exceeded entry limit" >&2
    exit 1
  fi

  relative_entry="${'${'}entry#"$target"/}"

  if [ -L "$entry" ]; then
    file_type="SYMLINK"
    link_target=$(readlink -- "$entry")
  elif [ -d "$entry" ]; then
    file_type="DIRECTORY"
    link_target=""
  elif [ -f "$entry" ]; then
    file_type="FILE"
    link_target=""
  else
    file_type="OTHER"
    link_target=""
  fi

  metadata=$(stat -c '%s|%a|%Y|%i' -- "$entry")

  IFS='|' read -r size permissions modified_at inode <<< "$metadata"

  encoded_path=$(printf '%s' "$relative_entry" | base64 -w 0)
  encoded_target=$(printf '%s' "$link_target" | base64 -w 0)

  printf '%s|%s|%s|%s|%s|%s|%s\n' \
    "$encoded_path" \
    "$file_type" \
    "$size" \
    "$permissions" \
    "$modified_at" \
    "$inode" \
    "$encoded_target"

done
`;

  const exec = await container.exec({
    Cmd: [
      'timeout',
      '10s',
      'bash',
      '-c',
      inspectionScript,
      'list-files',
      relativePath,
    ],
    User: '10001:10001',
    WorkingDir: '/workspace',
    AttachStdout: true,
    AttachStderr: true,
    AttachStdin: false,
    Tty: false,
  });

  const stdoutChunks: Buffer[] = [];
  const stderrChunks: Buffer[] = [];

  const stdoutCollector = new Writable({
    write: (chunk: Buffer, _encoding, callback) => {
      stdoutChunks.push(Buffer.from(chunk));
      callback();
    },
  });

  const stderrCollector = new Writable({
    write: (chunk: Buffer, _encoding, callback) => {
      stderrChunks.push(Buffer.from(chunk));
      callback();
    },
  });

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

  const stdout = Buffer.concat(stdoutChunks).toString('utf8');
  const stderr = Buffer.concat(stderrChunks).toString('utf8');

  if (inspection.ExitCode !== 0) {
    throw new Error(
      `Recursive filesystem inspection failed: ${
        stderr || 'Unknown error'
      }`,
    );
  }

  const lines = stdout
    .split('\n')
    .filter((line) => line.length > 0);

  // if (lines.length > 1000) {
  //   throw new Error('Filesystem inspection exceeded entry limit');
  // }

  return lines.map((line): SandboxFileEntry => {
    const parts = line.split('|');
    

    if (parts.length !== 7) {
      throw new Error('Invalid filesystem entry response');
    }

    const [
      encodedPath,
      type,
      rawSize,
      permissions,
      rawModifiedAt,
      rawInode,
      encodedTarget,
    ] = parts;

    const size = Number(rawSize);
const modifiedAt = Number(rawModifiedAt);
const inode = Number(rawInode);

const decodedPath = Buffer.from(encodedPath, 'base64').toString('utf8');

if (
  !decodedPath ||
  decodedPath.startsWith('/') ||
  decodedPath.includes('\0') ||
  decodedPath.split('/').some(
    (segment) => segment === '..' || segment === '' || segment === '.',
  ) ||
  !['FILE', 'DIRECTORY', 'SYMLINK', 'OTHER'].includes(type) ||
  !Number.isSafeInteger(size) ||
  size < 0 ||
  !Number.isSafeInteger(modifiedAt) ||
  !Number.isSafeInteger(inode) ||
  !/^[0-7]{3,4}$/.test(permissions)
) {
  throw new Error('Invalid filesystem metadata');
}

    return {
      path: decodedPath,
      type: type as SandboxFileEntry['type'],
      size,
      permissions,
      modifiedAtMs: modifiedAt * 1000,
      inode,
      linkTarget: encodedTarget
        ? Buffer.from(encodedTarget, 'base64').toString('utf8')
        : null,
    };
  });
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
  