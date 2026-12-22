import {
    Injectable,
    BadRequestException,
    NotFoundException,
    ConflictException,
  } from '@nestjs/common';
  
  import {
    ChallengeEvaluationType,
    ExecutionSessionStatus,
    CommandExecutionStatus,
  } from '../../generated/prisma/client';
  
  import { PrismaService } from '../../prisma/prisma.service';
  import { SandboxManagerService } from '../../execution/sandbox/sandbox-manager.service';
  import { SandboxPathInspection } from '../../execution/sandbox/sandbox.interface';
  
  import {
    FilesystemCheck,
    FilesystemCheckType,
    ChallengeEvaluationResult,
    EvaluationCheckResult,
  } from '../evaluation.types';
  
  import { validateLinuxFilesystemConfig } from '../evaluation-config.validator';
  import { ChallengeEvaluator } from '../interfaces/challenge-evaluator.interface';
  @Injectable()
  export class LinuxFilesystemEvaluator implements ChallengeEvaluator {
    readonly type = ChallengeEvaluationType.LINUX_FILESYSTEM;
  
    constructor(
      private readonly prisma: PrismaService,
      private readonly sandboxManager: SandboxManagerService,
    ) {}
  
    async evaluate(
      attemptId: string,
      config: unknown,
    ): Promise<ChallengeEvaluationResult> {
      if (!attemptId?.trim()) {
        throw new BadRequestException('Attempt ID is required');
      }
  
      const attempt = await this.prisma.challengeAttempt.findUnique({
        where: { id: attemptId },
        select: {
          id: true,
          executionSession: {
            select: {
              containerId: true,
              status: true,
            },
          },
          commandExecutions: {
            where: {
              status: {
                in: [
                  CommandExecutionStatus.QUEUED,
                  CommandExecutionStatus.RUNNING,
                ],
              },
            },
            select: {
              id: true,
              status: true,
            },
            take: 1,
          },
        },
      });
  
      if (!attempt) {
        throw new NotFoundException('Challenge attempt not found');
      }
  
      const session = attempt.executionSession;
  
      if (
        !session ||
        session.status !== ExecutionSessionStatus.READY ||
        !session.containerId
      ) {
        throw new ConflictException(
          'Attempt sandbox is not ready for evaluation',
        );
      }
  
      if (attempt.commandExecutions.length > 0) {
        throw new ConflictException(
          'Cannot evaluate while commands are queued or running',
        );
      }
  
      const sandbox = await this.sandboxManager.getSession(
        session.containerId,
      );
  
      if (!sandbox) {
        throw new ConflictException(
          'Attempt sandbox is no longer available',
        );
      }
  
      const validatedConfig =
        validateLinuxFilesystemConfig(config);
  
      const results: EvaluationCheckResult[] = [];
  
      for (const check of validatedConfig.checks) {
        const inspection = await this.sandboxManager.inspectPath(
          session.containerId,
          check.path,
        );
  
        results.push(this.evaluateCheck(check, inspection));
      }
  
      const passedChecks = results.filter(
        (result) => result.passed,
      ).length;
  
      const totalChecks = results.length;
  
      const score = Math.round(
        (passedChecks / totalChecks) * 100,
      );
  
      return {
        passed: passedChecks === totalChecks,
        score,
        totalChecks,
        passedChecks,
        checks: results,
      };
    }
  
    private evaluateCheck(
      check: FilesystemCheck,
      inspection: SandboxPathInspection,
    ): EvaluationCheckResult {
      let passed = false;
      let message = '';
  
      switch (check.type) {
        case FilesystemCheckType.DIRECTORY_EXISTS:
          passed =
            inspection.exists &&
            inspection.type === 'DIRECTORY';
  
          message = passed
            ? 'Directory exists'
            : 'Expected directory was not found';
  
          break;
  
        case FilesystemCheckType.FILE_EXISTS:
          passed =
            inspection.exists &&
            inspection.type === 'FILE';
  
          message = passed
            ? 'File exists'
            : 'Expected file was not found';
  
          break;
  
        case FilesystemCheckType.FILE_EMPTY:
          passed =
            inspection.exists &&
            inspection.type === 'FILE' &&
            inspection.size === 0;
  
          message = passed
            ? 'File is empty'
            : 'Expected an empty file';
  
          break;
  
        case FilesystemCheckType.FILE_CONTENT_EQUALS:
          passed =
            inspection.exists &&
            inspection.type === 'FILE' &&
            inspection.content === check.expectedContent;
  
          message = passed
            ? 'File content matches'
            : 'File content does not match';
  
          break;
  
        case FilesystemCheckType.PATH_NOT_EXISTS:
          passed = !inspection.exists;
  
          message = passed
            ? 'Path does not exist'
            : 'Path should not exist';
  
          break;
  
        case FilesystemCheckType.SYMLINK_EXISTS:
          passed =
            inspection.exists &&
            inspection.type === 'SYMLINK';
  
          message = passed
            ? 'Symbolic link exists'
            : 'Expected symbolic link was not found';
  
          break;
  
          case FilesystemCheckType.FILE_PERMISSIONS:
            passed =
              inspection.exists &&
              (inspection.type === 'FILE' ||
                inspection.type === 'DIRECTORY') &&
              inspection.permissions === check.expectedPermissions;
          
            message = passed
              ? 'Permissions match'
              : 'Expected permissions do not match';
          
            break;
        default:
          throw new BadRequestException(
            `Unsupported filesystem check: ${check.type}`,
          );
      }
  
      return {
        type: check.type,
        path: check.path,
        passed,
        message,
      };
    }
  }
  