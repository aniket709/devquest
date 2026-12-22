
export interface SandboxSession {
    sandboxId: string;
  }
  
  export interface SandboxCommandOptions {
    timeoutMs: number;
  }
  
  export interface SandboxCommandResult {
    stdout: string;
    stderr: string;
    exitCode: number;
  }
export interface SandboxPathInspection {
  exists: boolean;
  type: 'FILE' | 'DIRECTORY' | 'SYMLINK' | 'OTHER' | 'MISSING';
  size: number | null;
  permissions: string | null;
  content: string | null;
  linkTarget: string | null;
}
 export interface SandboxFileEntry {
  path: string;
  type: 'FILE' | 'DIRECTORY' | 'SYMLINK' | 'OTHER';
  size: number;
  permissions: string;
  modifiedAtMs: number;
  inode: number;
  linkTarget: string | null;
}

  export abstract class SandboxAdapter {
    /**
     * Creates an isolated environment for one challenge attempt.
     */
    abstract createSession(attemptId: string): Promise<SandboxSession>;
  
    /**
     * Recovers an existing sandbox after worker restart.
     */
    abstract getSession(sandboxId: string): Promise<SandboxSession | null>;
  
    /**
     * Executes a command inside an existing attempt environment.
     */
    abstract executeCommand(
      sandboxId: string,
      command: string,
      options: SandboxCommandOptions,
    ): Promise<SandboxCommandResult>;


/**
 * Inspects a path inside the attempt's workspace.
 */
abstract inspectPath(
  sandboxId: string,
  relativePath: string,
): Promise<SandboxPathInspection>;

 /**
   * Recursively lists filesystem entries inside a directory.
   */
 abstract listFiles(
  sandboxId: string,
  relativePath: string,
): Promise<SandboxFileEntry[]>;

  
    /**
     * Terminates and cleans up an attempt environment.
     */
    abstract destroySession(sandboxId: string): Promise<void>;
  }
  