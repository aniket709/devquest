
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
  
  export interface EvaluationCheckResult {
    type: FilesystemCheckType;
    path: string;
    passed: boolean;
    message: string;
  }
  
  export interface ChallengeEvaluationResult {
    passed: boolean;
    score: number;
    totalChecks: number;
    passedChecks: number;
    checks: EvaluationCheckResult[];
  }
  