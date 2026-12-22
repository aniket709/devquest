export enum FilesystemCheckType {
  DIRECTORY_EXISTS = 'DIRECTORY_EXISTS',
  FILE_EXISTS = 'FILE_EXISTS',
  FILE_EMPTY = 'FILE_EMPTY',
  FILE_CONTENT_EQUALS = 'FILE_CONTENT_EQUALS',
  PATH_NOT_EXISTS = 'PATH_NOT_EXISTS',
  SYMLINK_EXISTS = 'SYMLINK_EXISTS',
  FILE_PERMISSIONS = 'FILE_PERMISSIONS',
}

export interface FilesystemCheck {
  type: FilesystemCheckType;
  path: string;
  expectedContent?: string;
  expectedPermissions?: string;
}

export interface LinuxFilesystemEvaluationConfig {
  version: 1;
  checks: FilesystemCheck[];
}

// Generic result shared by every evaluator.
export interface EvaluationCheckResult {
  type: string;
  path?: string;
  target?: string;
  passed: boolean;
  message: string;
  label?: string;
}

export interface ChallengeEvaluationResult {
  passed: boolean;
  score: number;
  totalChecks: number;
  passedChecks: number;
  checks: EvaluationCheckResult[];
}
export enum CommandOutputCheckType {
  STDOUT_EQUALS = 'STDOUT_EQUALS',
  STDOUT_CONTAINS = 'STDOUT_CONTAINS',
  STDOUT_REGEX = 'STDOUT_REGEX',
  STDERR_CONTAINS = 'STDERR_CONTAINS',
  EXIT_CODE_EQUALS = 'EXIT_CODE_EQUALS',
}

export interface CommandOutputCheck {
  type: CommandOutputCheckType;
  commandContains: string;
  expectedValue: string | number;
  label?: string;
}

export interface LinuxCommandOutputEvaluationConfig {
  version: 1;
  checks: CommandOutputCheck[];
}

export enum ArchiveCheckType {
  TAR_VALID = 'TAR_VALID',
  GZIP_VALID = 'GZIP_VALID',
  TAR_CONTAINS_PATH = 'TAR_CONTAINS_PATH',
  TAR_NOT_CONTAINS_PATH = 'TAR_NOT_CONTAINS_PATH',
  TAR_GZIP_CONTAINS_PATH = 'TAR_GZIP_CONTAINS_PATH',
  TAR_GZIP_NOT_CONTAINS_PATH = 'TAR_GZIP_NOT_CONTAINS_PATH',
}

export interface ArchiveCheck {
  type: ArchiveCheckType;
  archivePath: string;
  expectedEntry?: string;
  label?: string;
}

export interface LinuxArchiveEvaluationConfig {
  version: 1;
  checks: ArchiveCheck[];
}

export enum ProcessCheckType {
  PROCESS_NAME_RUNNING = 'PROCESS_NAME_RUNNING',
  PROCESS_NAME_NOT_RUNNING = 'PROCESS_NAME_NOT_RUNNING',
  PORT_LISTENING = 'PORT_LISTENING',
  PORT_NOT_LISTENING = 'PORT_NOT_LISTENING',
  PID_FILE_PROCESS_RUNNING = 'PID_FILE_PROCESS_RUNNING',
  PID_FILE_PROCESS_STOPPED = 'PID_FILE_PROCESS_STOPPED',
  PROCESS_TREE_CONTAINS = 'PROCESS_TREE_CONTAINS',
}

export interface ProcessCheck {
  type: ProcessCheckType;
  processName?: string;
  port?: number;
  pidFile?: string;
  label?: string;
}

export interface LinuxProcessEvaluationConfig {
  version: 1;
  checks: ProcessCheck[];
}