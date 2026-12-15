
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
     * Terminates and cleans up an attempt environment.
     */
    abstract destroySession(sandboxId: string): Promise<void>;
  }
  