export interface WorkspaceFileConfig {
  path: string;
  content: string;
  permissions?: string;
}

export interface WorkspaceDirectoryConfig {
  path: string;
  permissions?: string;
}

export enum WorkspaceProcessType {
  NAMED_SLEEP = 'NAMED_SLEEP',
  PID_SLEEP = 'PID_SLEEP',
  TCP_LISTENER = 'TCP_LISTENER',
}

export interface WorkspaceProcessConfig {
  type: WorkspaceProcessType;
  name?: string;
  pidFile?: string;
  port?: number;
}

export interface WorkspaceConfig {
  version: 1;
  files: WorkspaceFileConfig[];
  directories: WorkspaceDirectoryConfig[];
  processes?: WorkspaceProcessConfig[];
}