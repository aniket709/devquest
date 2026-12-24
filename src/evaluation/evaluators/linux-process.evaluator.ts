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
    ProcessCheck,
    ProcessCheckType,
    ChallengeEvaluationResult,
    EvaluationCheckResult,
  } from '../evaluation.types';
  
  import { validateLinuxProcessConfig } from './process-config.validator';
  import { ChallengeEvaluator } from '../interfaces/challenge-evaluator.interface';
  
  @Injectable()
  export class LinuxProcessEvaluator implements ChallengeEvaluator {
    readonly type = ChallengeEvaluationType.LINUX_PROCESS;
  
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
        throw new ConflictException('Commands are still running');
      }
  
      const sandbox = await this.sandboxManager.getSession(
        session.containerId,
      );
  
      if (!sandbox) {
        throw new ConflictException('Attempt sandbox is unavailable');
      }
  
      const validated = validateLinuxProcessConfig(config);
  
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
  
    private async evaluateCheck(
      sandboxId: string,
      check: ProcessCheck,
    ): Promise<EvaluationCheckResult> {
      let command: string;
  
      switch (check.type) {
        case ProcessCheckType.PROCESS_NAME_RUNNING:
          command = `pgrep -x -- ${this.shellQuote(check.processName!)}`;
          break;
  
          case ProcessCheckType.PROCESS_NAME_NOT_RUNNING:
            command =
              `if pgrep -x -- ${this.shellQuote(check.processName!)} >/dev/null 2>&1; ` +
              `then exit 1; else status=$?; [ "$status" -eq 1 ]; fi`;
            break;

        case ProcessCheckType.PORT_LISTENING:
  command =
    `listeners=$(ss -ltnH) || exit 2; ` +
    `printf '%s\\n' "$listeners" | ` +
    `awk '$4 ~ /:${check.port}$/ { found=1 } END { exit !found }'`;
  break;

  
        case ProcessCheckType.PORT_NOT_LISTENING:
  command =
    `listeners=$(ss -ltnH) || exit 2; ` +
    `printf '%s\\n' "$listeners" | ` +
    `awk '$4 ~ /:${check.port}$/ { found=1 } END { exit found }'`;
  break;
  
  case ProcessCheckType.PID_FILE_PROCESS_RUNNING: {
    const path = this.shellQuote(check.pidFile!);
  
    command =
      `cd /workspace && ` +
      `pid=$(cat -- ${path}) && ` +
      `case "$pid" in ''|*[!0-9]*) exit 2;; esac && ` +
      `kill -0 "$pid" 2>/dev/null && ` +
      `state=$(ps -o stat= -p "$pid" 2>/dev/null || true) && ` +
      `case "$state" in ''|Z*) exit 1;; *) exit 0;; esac`;
    break;
  }
  
       
  case ProcessCheckType.PID_FILE_PROCESS_STOPPED: {
    const path = this.shellQuote(check.pidFile!);
  
    command =
      `cd /workspace && ` +
      `pid=$(cat -- ${path}) && ` +
      `case "$pid" in ''|*[!0-9]*) exit 2;; esac && ` +
      `state=$(ps -o stat= -p "$pid" 2>/dev/null || true) && ` +
      `case "$state" in ''|Z*) exit 0;; *) exit 1;; esac`;
    break;
  }

  
        case ProcessCheckType.PROCESS_TREE_CONTAINS:
          command =
            `ps -eo pid=,ppid=,comm= --forest | ` +
            `awk -v target=${this.shellQuote(check.processName!)} ` +
            `'$3 == target { found=1 } END { exit !found }'`;
          break;
  
        default:
          throw new BadRequestException('Unsupported process check');
      }
  
      const result = await this.sandboxManager.executeCommand(
        sandboxId,
        command,
        { timeoutMs: 5000 },
      );
  
      const passed = result.exitCode === 0;
  
      return {
        type: check.type,
        passed,
        message: passed
          ? 'Process validation passed'
          : 'Process validation failed',
        ...(check.processName ? { target: check.processName } : {}),
        ...(check.pidFile ? { path: check.pidFile } : {}),
        ...(check.label ? { label: check.label } : {}),
      };
    }
  }