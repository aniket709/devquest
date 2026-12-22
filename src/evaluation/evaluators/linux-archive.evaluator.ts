import {
    Injectable,
    BadRequestException,
    NotFoundException,
    ConflictException,
  } from '@nestjs/common';
  
  import {
    ChallengeEvaluationType,
    CommandExecutionStatus,
    ExecutionSessionStatus,
  } from '../../generated/prisma/client';
  
  import { PrismaService } from '../../prisma/prisma.service';
  import { SandboxManagerService } from '../../execution/sandbox/sandbox-manager.service';
  
  import {
    ArchiveCheck,
    ArchiveCheckType,
    ChallengeEvaluationResult,
    EvaluationCheckResult,
  } from '../evaluation.types';
  
  import { validateLinuxArchiveConfig } from '../archive-config.validator';
  import { ChallengeEvaluator } from '../interfaces/challenge-evaluator.interface';
  
  @Injectable()
  export class LinuxArchiveEvaluator implements ChallengeEvaluator {
    readonly type = ChallengeEvaluationType.LINUX_ARCHIVE;
  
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
            take: 1,
            select: { id: true },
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
        throw new ConflictException('Attempt sandbox is not ready');
      }
  
      if (attempt.commandExecutions.length > 0) {
        throw new ConflictException(
          'Cannot evaluate while commands are running',
        );
      }
  
      const sandbox = await this.sandboxManager.getSession(
        session.containerId,
      );
  
      if (!sandbox) {
        throw new ConflictException('Attempt sandbox is unavailable');
      }
  
      const validated = validateLinuxArchiveConfig(config);
  
      const results: EvaluationCheckResult[] = [];
  
      for (const check of validated.checks) {
        results.push(
          await this.evaluateCheck(session.containerId, check),
        );
      }
  
      const passedChecks = results.filter((item) => item.passed).length;
      const totalChecks = results.length;
  
      return {
        passed: passedChecks === totalChecks,
        score: Math.round((passedChecks / totalChecks) * 100),
        totalChecks,
        passedChecks,
        checks: results,
      };
    }
  
    private shellQuote(value: string): string {
      return `'${value.replace(/'/g, "'\\''")}'`;
    }
  
    private normalizeEntry(value: string): string {
      return value.replace(/^(\.\/)+/, '').replace(/\/+$/, '');
    }
private async evaluateCheck(
    sandboxId: string,
    check: ArchiveCheck,
  ): Promise<EvaluationCheckResult> {
    const archivePath = this.shellQuote(check.archivePath);
  
    let command: string;
  
    switch (check.type) {
      case ArchiveCheckType.TAR_VALID:
        command = `cd /workspace && tar -tf ${archivePath} >/dev/null`;
        break;
  
      case ArchiveCheckType.GZIP_VALID:
        command = `cd /workspace && gzip -t -- ${archivePath}`;
        break;
  
      case ArchiveCheckType.TAR_CONTAINS_PATH:
      case ArchiveCheckType.TAR_NOT_CONTAINS_PATH:
        command = `cd /workspace && tar -tf ${archivePath}`;
        break;
  
      case ArchiveCheckType.TAR_GZIP_CONTAINS_PATH:
      case ArchiveCheckType.TAR_GZIP_NOT_CONTAINS_PATH:
        command = `cd /workspace && tar -tzf ${archivePath}`;
        break;
  
      default:
        throw new BadRequestException('Unsupported archive check');
    }
  
    const result = await this.sandboxManager.executeCommand(
      sandboxId,
      command,
      { timeoutMs: 5000 },
    );
  
    let passed = result.exitCode === 0;
  
    const entryCheckTypes = [
      ArchiveCheckType.TAR_CONTAINS_PATH,
      ArchiveCheckType.TAR_NOT_CONTAINS_PATH,
      ArchiveCheckType.TAR_GZIP_CONTAINS_PATH,
      ArchiveCheckType.TAR_GZIP_NOT_CONTAINS_PATH,
    ];
  
    if (passed && check.expectedEntry && entryCheckTypes.includes(check.type)) {
      const entries = result.stdout
        .split('\n')
        .map((entry) => this.normalizeEntry(entry.trim()))
        .filter(Boolean);
  
      const exists = entries.includes(
        this.normalizeEntry(check.expectedEntry),
      );
  
      const exclusionTypes = [
        ArchiveCheckType.TAR_NOT_CONTAINS_PATH,
        ArchiveCheckType.TAR_GZIP_NOT_CONTAINS_PATH,
      ];
  
      passed = exclusionTypes.includes(check.type) ? !exists : exists;
    }
  
    return {
        type: check.type,
        passed,
        label: check.label ?? check.type,
        message: passed
          ? 'Archive check passed'
          : 'Archive check failed',
      };
  }
  
  }