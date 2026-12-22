import {
    ProcessCheck,
    ProcessCheckType,
    LinuxProcessEvaluationConfig,
  } from '../evaluation.types';
  
  const MAX_CHECKS = 20;
  
  function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }
  
  function validPath(value: unknown): value is string {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > 256 ||
      value.startsWith('/') ||
      value.includes('\0')
    ) {
      return false;
    }
  
    return !value.split('/').some(
      (part) => !part || part === '.' || part === '..',
    );
  }
  
  export function validateLinuxProcessConfig(
    config: unknown,
  ): LinuxProcessEvaluationConfig {
    if (!isRecord(config) || config.version !== 1) {
      throw new Error('Invalid process evaluation config');
    }
  
    if (
      !Array.isArray(config.checks) ||
      config.checks.length === 0 ||
      config.checks.length > MAX_CHECKS
    ) {
      throw new Error('Invalid process checks');
    }
  
    const checks: ProcessCheck[] = config.checks.map((raw) => {
      if (!isRecord(raw)) {
        throw new Error('Invalid process check');
      }
  
      const allowed = ['type', 'processName', 'port', 'pidFile', 'label'];
  
      if (Object.keys(raw).some((key) => !allowed.includes(key))) {
        throw new Error('Unknown process check property');
      }
  
      if (
        !Object.values(ProcessCheckType).includes(
          raw.type as ProcessCheckType,
        )
      ) {
        throw new Error('Unsupported process check type');
      }
  
      const type = raw.type as ProcessCheckType;
  
      const needsName = [
        ProcessCheckType.PROCESS_NAME_RUNNING,
        ProcessCheckType.PROCESS_NAME_NOT_RUNNING,
        ProcessCheckType.PROCESS_TREE_CONTAINS,
      ].includes(type);
  
      const needsPort = [
        ProcessCheckType.PORT_LISTENING,
        ProcessCheckType.PORT_NOT_LISTENING,
      ].includes(type);
  
      const needsPidFile = [
        ProcessCheckType.PID_FILE_PROCESS_RUNNING,
        ProcessCheckType.PID_FILE_PROCESS_STOPPED,
      ].includes(type);
  
      if (
        needsName &&
        (typeof raw.processName !== 'string' ||
          !/^[a-zA-Z0-9_.-]{1,64}$/.test(raw.processName))
      ) {
        throw new Error('Invalid process name');
      }
  
      if (
        needsPort &&
        (typeof raw.port !== 'number' ||
          !Number.isInteger(raw.port) ||
          raw.port < 1 ||
          raw.port > 65535)
      ) {
        throw new Error('Invalid port');
      }
  
      if (needsPidFile && !validPath(raw.pidFile)) {
        throw new Error('Invalid PID file path');
      }
  
      if (
        raw.label !== undefined &&
        (typeof raw.label !== 'string' || raw.label.length > 100)
      ) {
        throw new Error('Invalid process check label');
      }
  
      const requiredKeys = [
        ...(needsName ? ['processName'] : []),
        ...(needsPort ? ['port'] : []),
        ...(needsPidFile ? ['pidFile'] : []),
      ];
  
      const unusedKeys = ['processName', 'port', 'pidFile'].filter(
        (key) => !requiredKeys.includes(key) && raw[key] !== undefined,
      );
  
      if (unusedKeys.length > 0) {
        throw new Error('Unexpected process check property');
      }
  
      return {
        type,
        ...(needsName ? { processName: raw.processName as string } : {}),
        ...(needsPort ? { port: raw.port as number } : {}),
        ...(needsPidFile ? { pidFile: raw.pidFile as string } : {}),
        ...(raw.label ? { label: raw.label as string } : {}),
      };
    });
  
    return { version: 1, checks };
  }