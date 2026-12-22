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
  import {
    ChallengeEvaluationResult,
    EvaluationCheckResult,
    CommandOutputCheck,
    CommandOutputCheckType,
  } from '../evaluation.types';
  
  import { validateLinuxCommandOutputConfig } from '../command-output-config.validator';
  import { ChallengeEvaluator } from '../interfaces/challenge-evaluator.interface';
  
  @Injectable()
  export class LinuxCommandOutputEvaluator implements ChallengeEvaluator {
    readonly type = ChallengeEvaluationType.LINUX_COMMAND_OUTPUT;
  
    constructor(private readonly prisma: PrismaService) {}
  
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
              status: true,
            },
          },
          commandExecutions: {
            where: {
              status: CommandExecutionStatus.COMPLETED,
            },
            orderBy: {
              sequence: 'asc',
            },
            select: {
              command: true,
              stdout: true,
              stderr: true,
              exitCode: true,
              status: true,
            },
          },
        },
      });
  
      if (!attempt) {
        throw new NotFoundException('Challenge attempt not found');
      }
  
      if (
        !attempt.executionSession ||
        attempt.executionSession.status !== ExecutionSessionStatus.READY
      ) {
        throw new ConflictException('Attempt sandbox is not ready');
      }
  
      const validatedConfig = validateLinuxCommandOutputConfig(config);
  
      const results = validatedConfig.checks.map((check) =>
        this.evaluateCheck(check, attempt.commandExecutions),
      );
  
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
  
    private evaluateCheck(
      check: CommandOutputCheck,
      executions: {
        command: string;
        stdout: string | null;
        stderr: string | null;
        exitCode: number | null;
      }[],
    ): EvaluationCheckResult {
      const matchingExecutions = executions.filter((execution) =>
        execution.command.includes(check.commandContains),
      );
  
      let passed = false;
  
      for (const execution of matchingExecutions) {
        const stdout = execution.stdout ?? '';
        const stderr = execution.stderr ?? '';
  
        switch (check.type) {
          case CommandOutputCheckType.STDOUT_EQUALS:
            passed = stdout.trimEnd() === check.expectedValue;
            break;
  
          case CommandOutputCheckType.STDOUT_CONTAINS:
            passed = stdout.includes(check.expectedValue as string);
            break;
  
          case CommandOutputCheckType.STDOUT_REGEX:
            passed = new RegExp(check.expectedValue as string).test(stdout);
            break;
  
          case CommandOutputCheckType.STDERR_CONTAINS:
            passed = stderr.includes(check.expectedValue as string);
            break;
  
          case CommandOutputCheckType.EXIT_CODE_EQUALS:
            passed = execution.exitCode === check.expectedValue;
            break;
  
          default:
            throw new BadRequestException(
              `Unsupported command output check: ${check.type}`,
            );
        }
  
        if (passed) break;
      }
  
      return {
        type: check.type,
        passed,
        message: passed
          ? 'Command output matches expected result'
          : matchingExecutions.length === 0
            ? 'No completed matching command execution was found'
            : 'Command output does not match expected result',
        ...(check.label ? { label: check.label } : {}),
      };
    }
  }