export interface WorkspaceFileConfig {
    path: string;
    content: string;
    permissions?: string;
  }
  
  export interface WorkspaceDirectoryConfig {
    path: string;
    permissions?: string;
  }
  
  export interface WorkspaceConfig {
    version: 1;
    files: WorkspaceFileConfig[];
    directories: WorkspaceDirectoryConfig[];
  }