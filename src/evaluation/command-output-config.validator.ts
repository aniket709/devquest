import {
    CommandOutputCheck,
    CommandOutputCheckType,
    LinuxCommandOutputEvaluationConfig,
  } from './evaluation.types';
  
  const MAX_CHECKS = 20;
  const MAX_COMMAND_LENGTH = 512;
  const MAX_EXPECTED_LENGTH = 65536;
  
  function isRecord(value: unknown): value is Record<string, unknown> {
    return (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value)
    );
  }
  
  export function validateLinuxCommandOutputConfig(
    config: unknown,
  ): LinuxCommandOutputEvaluationConfig {
    if (!isRecord(config)) {
      throw new Error('Evaluation config must be an object');
    }
  
    if (
      config.version !== 1 ||
      !Array.isArray(config.checks) ||
      config.checks.length === 0 ||
      config.checks.length > MAX_CHECKS
    ) {
      throw new Error('Invalid command output evaluation config');
    }
  
    const checks: CommandOutputCheck[] = config.checks.map(
      (raw: unknown) => {
        if (!isRecord(raw)) {
          throw new Error('Invalid command output check');
        }
  
        const allowedKeys = [
          'type',
          'commandContains',
          'expectedValue',
          'label',
        ];
  
        if (Object.keys(raw).some((key) => !allowedKeys.includes(key))) {
          throw new Error('Unknown command output check property');
        }
  
        if (
          typeof raw.commandContains !== 'string' ||
          !raw.commandContains.trim() ||
          raw.commandContains.length > MAX_COMMAND_LENGTH
        ) {
          throw new Error('Invalid commandContains value');
        }
  
        if (
          typeof raw.label !== 'undefined' &&
          (typeof raw.label !== 'string' || raw.label.length > 100)
        ) {
          throw new Error('Invalid check label');
        }
  
        if (
          !Object.values(CommandOutputCheckType).includes(
            raw.type as CommandOutputCheckType,
          )
        ) {
          throw new Error('Unsupported command output check type');
        }
  
        const type = raw.type as CommandOutputCheckType;
  
        if (type === CommandOutputCheckType.EXIT_CODE_EQUALS) {
          if (
            typeof raw.expectedValue !== 'number' ||
            !Number.isInteger(raw.expectedValue) ||
            raw.expectedValue < 0 ||
            raw.expectedValue > 255
          ) {
            throw new Error('Expected exit code must be between 0 and 255');
          }
        } else {
          if (
            typeof raw.expectedValue !== 'string' ||
            raw.expectedValue.length > MAX_EXPECTED_LENGTH
          ) {
            throw new Error('Invalid expected output value');
          }
        }
  
        if (type === CommandOutputCheckType.STDOUT_REGEX) {
          try {
            new RegExp(raw.expectedValue as string);
          } catch {
            throw new Error('Invalid output regular expression');
          }
        }
  
        return {
          type,
          commandContains: raw.commandContains,
          expectedValue: raw.expectedValue as string | number,
          ...(raw.label ? { label: raw.label as string } : {}),
        };
      },
    );
  
    return { version: 1, checks };
  }