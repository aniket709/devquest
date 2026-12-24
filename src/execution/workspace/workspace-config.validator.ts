
import { BadRequestException } from '@nestjs/common';
import {
  WorkspaceConfig,
  WorkspaceProcessType,
} from './workspace.types';

const MAX_ENTRIES = 100;
const MAX_PROCESSES = 10;
const MAX_PATH_LENGTH = 256;
const MAX_FILE_CONTENT_LENGTH = 65536;
const MAX_TOTAL_CONTENT_LENGTH = 1024 * 1024;

function validatePath(path: unknown): path is string {
  if (typeof path !== 'string' || path.length === 0) {
    return false;
  }

  if (
    path.length > MAX_PATH_LENGTH ||
    path.startsWith('/') ||
    path.includes('\0') ||
    /[\x00-\x1f\x7f]/.test(path)
  ) {
    return false;
  }

  return path.split('/').every(
    (segment) =>
      segment.length > 0 &&
      segment !== '.' &&
      segment !== '..',
  );
}

function validatePermissions(permissions: unknown): boolean {
  return (
    permissions === undefined ||
    (typeof permissions === 'string' &&
      /^[0-7]{3,4}$/.test(permissions))
  );
}

export function validateWorkspaceConfig(
  input: unknown,
): WorkspaceConfig {
  if (
    input === null ||
    typeof input !== 'object' ||
    Array.isArray(input)
  ) {
    throw new BadRequestException('Invalid workspace configuration');
  }

  const config = input as Record<string, unknown>;

  const allowedKeys = [
    'version',
    'files',
    'directories',
    'processes',
  ];

  if (Object.keys(config).some((key) => !allowedKeys.includes(key))) {
    throw new BadRequestException(
      'Workspace configuration contains unsupported properties',
    );
  }

  if (config.version !== 1) {
    throw new BadRequestException(
      'Unsupported workspace configuration version',
    );
  }

  if (
    !Array.isArray(config.files) ||
    !Array.isArray(config.directories)
  ) {
    throw new BadRequestException(
      'Workspace files and directories must be arrays',
    );
  }

  if (
    config.files.length > MAX_ENTRIES ||
    config.directories.length > MAX_ENTRIES
  ) {
    throw new BadRequestException(
      'Workspace configuration contains too many entries',
    );
  }

  if (
    config.processes !== undefined &&
    !Array.isArray(config.processes)
  ) {
    throw new BadRequestException(
      'Workspace processes must be an array',
    );
  }

  const processes = (config.processes ?? []) as unknown[];

  if (processes.length > MAX_PROCESSES) {
    throw new BadRequestException(
      'Workspace configuration contains too many processes',
    );
  }

  const paths = new Map<string, 'FILE' | 'DIRECTORY'>();
  let totalContentLength = 0;

  for (const file of config.files) {
    if (
      file === null ||
      typeof file !== 'object' ||
      Array.isArray(file)
    ) {
      throw new BadRequestException('Invalid workspace file entry');
    }

    const entry = file as Record<string, unknown>;

    if (
      Object.keys(entry).some(
        (key) => !['path', 'content', 'permissions'].includes(key),
      )
    ) {
      throw new BadRequestException(
        'Workspace file contains unsupported properties',
      );
    }

    if (!validatePath(entry.path)) {
      throw new BadRequestException('Invalid workspace file path');
    }

    if (typeof entry.content !== 'string') {
      throw new BadRequestException(
        'Workspace file content must be a string',
      );
    }

    if (!validatePermissions(entry.permissions)) {
      throw new BadRequestException(
        'Invalid workspace file permissions',
      );
    }

    if (entry.content.length > MAX_FILE_CONTENT_LENGTH) {
      throw new BadRequestException(
        'Workspace file content exceeds the size limit',
      );
    }

    if (paths.has(entry.path)) {
      throw new BadRequestException(
        `Duplicate workspace path: ${entry.path}`,
      );
    }

    paths.set(entry.path, 'FILE');
    totalContentLength += Buffer.byteLength(entry.content, 'utf8');
  }

  for (const directory of config.directories) {
    if (
      directory === null ||
      typeof directory !== 'object' ||
      Array.isArray(directory)
    ) {
      throw new BadRequestException(
        'Invalid workspace directory entry',
      );
    }

    const entry = directory as Record<string, unknown>;

    if (
      Object.keys(entry).some(
        (key) => !['path', 'permissions'].includes(key),
      )
    ) {
      throw new BadRequestException(
        'Workspace directory contains unsupported properties',
      );
    }

    if (!validatePath(entry.path)) {
      throw new BadRequestException(
        'Invalid workspace directory path',
      );
    }

    if (!validatePermissions(entry.permissions)) {
      throw new BadRequestException(
        'Invalid workspace directory permissions',
      );
    }

    if (paths.has(entry.path)) {
      throw new BadRequestException(
        `Duplicate workspace path: ${entry.path}`,
      );
    }

    paths.set(entry.path, 'DIRECTORY');
  }

  for (const process of processes) {
    if (
      process === null ||
      typeof process !== 'object' ||
      Array.isArray(process)
    ) {
      throw new BadRequestException(
        'Invalid workspace process entry',
      );
    }

    const entry = process as Record<string, unknown>;

    if (typeof entry.type !== 'string') {
      throw new BadRequestException(
        'Workspace process type is required',
      );
    }

    switch (entry.type) {
      case WorkspaceProcessType.NAMED_SLEEP: {
        if (
          Object.keys(entry).some(
            (key) => !['type', 'name'].includes(key),
          )
        ) {
          throw new BadRequestException(
            'Named process contains unsupported properties',
          );
        }

        if (
          typeof entry.name !== 'string' ||
          !/^[a-zA-Z0-9_.-]{1,15}$/.test(entry.name)
        ) {
          throw new BadRequestException(
            'Invalid workspace process name',
          );
        }

        break;
      }

      case WorkspaceProcessType.PID_SLEEP: {
        if (
          Object.keys(entry).some(
            (key) => !['type', 'pidFile'].includes(key),
          )
        ) {
          throw new BadRequestException(
            'PID process contains unsupported properties',
          );
        }

        if (!validatePath(entry.pidFile)) {
          throw new BadRequestException(
            'Invalid workspace process PID file path',
          );
        }

        if (paths.has(entry.pidFile)) {
          throw new BadRequestException(
            `Duplicate workspace path: ${entry.pidFile}`,
          );
        }

        paths.set(entry.pidFile, 'FILE');
        break;
      }

      case WorkspaceProcessType.TCP_LISTENER: {
        if (
          Object.keys(entry).some(
            (key) => !['type', 'port'].includes(key),
          )
        ) {
          throw new BadRequestException(
            'TCP listener contains unsupported properties',
          );
        }

        if (
          typeof entry.port !== 'number' ||
          !Number.isInteger(entry.port) ||
          entry.port < 1 ||
          entry.port > 65535
        ) {
          throw new BadRequestException(
            'Invalid workspace process port',
          );
        }

        break;
      }

      default:
        throw new BadRequestException(
          'Unsupported workspace process type',
        );
    }
  }

  if (totalContentLength > MAX_TOTAL_CONTENT_LENGTH) {
    throw new BadRequestException(
      'Total workspace file content exceeds the size limit',
    );
  }

  paths.forEach((type, path) => {
    const segments = path.split('/');

    for (let i = 1; i < segments.length; i++) {
      const parentPath = segments.slice(0, i).join('/');
      const parentType = paths.get(parentPath);

      if (parentType === 'FILE') {
        throw new BadRequestException(
          `Workspace file cannot be a parent directory: ${parentPath}`,
        );
      }
    }

    if (type === 'FILE') {
      paths.forEach((_otherType, otherPath) => {
        if (otherPath.startsWith(`${path}/`)) {
          throw new BadRequestException(
            `Workspace file cannot contain another path: ${path}`,
          );
        }
      });
    }
  });

  return config as unknown as WorkspaceConfig;
}
