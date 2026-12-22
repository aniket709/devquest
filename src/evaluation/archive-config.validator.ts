import {
    ArchiveCheck,
    ArchiveCheckType,
    LinuxArchiveEvaluationConfig,
  } from './evaluation.types';
  
  const MAX_CHECKS = 20;
  const MAX_PATH_LENGTH = 256;
  
  function isRecord(value: unknown): value is Record<string, unknown> {
    return (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value)
    );
  }
  
  function validatePath(value: unknown): value is string {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      value.length > MAX_PATH_LENGTH ||
      value.startsWith('/') ||
      value.includes('\0')
    ) {
      return false;
    }
  
    return !value.split('/').some(
      (segment) => !segment || segment === '.' || segment === '..',
    );
  }
  
  export function validateLinuxArchiveConfig(
    config: unknown,
  ): LinuxArchiveEvaluationConfig {
    if (!isRecord(config) || config.version !== 1) {
      throw new Error('Invalid archive evaluation config');
    }
  
    if (
      !Array.isArray(config.checks) ||
      config.checks.length === 0 ||
      config.checks.length > MAX_CHECKS
    ) {
      throw new Error('Invalid archive checks');
    }
  
    const checks: ArchiveCheck[] = config.checks.map((raw) => {
      if (!isRecord(raw)) {
        throw new Error('Invalid archive check');
      }
  
      const allowed = ['type', 'archivePath', 'expectedEntry', 'label'];
  
      if (Object.keys(raw).some((key) => !allowed.includes(key))) {
        throw new Error('Unknown archive check property');
      }
  
      if (!validatePath(raw.archivePath)) {
        throw new Error('Invalid archive path');
      }
  
      if (
        !Object.values(ArchiveCheckType).includes(
          raw.type as ArchiveCheckType,
        )
      ) {
        throw new Error('Unsupported archive check type');
      }
  
      const type = raw.type as ArchiveCheckType;
  
      const requiresEntry = [
        ArchiveCheckType.TAR_CONTAINS_PATH,
        ArchiveCheckType.TAR_NOT_CONTAINS_PATH,
        ArchiveCheckType.TAR_GZIP_CONTAINS_PATH,
        ArchiveCheckType.TAR_GZIP_NOT_CONTAINS_PATH,
      ].includes(type);
  
      if (requiresEntry && !validatePath(raw.expectedEntry)) {
        throw new Error('A valid expectedEntry is required');
      }
  
      if (!requiresEntry && raw.expectedEntry !== undefined) {
        throw new Error('expectedEntry is not supported for this check');
      }
  
      if (
        raw.label !== undefined &&
        (typeof raw.label !== 'string' || raw.label.length > 100)
      ) {
        throw new Error('Invalid archive check label');
      }
  
      return {
        type,
        archivePath: raw.archivePath,
        ...(requiresEntry
          ? { expectedEntry: raw.expectedEntry as string }
          : {}),
        ...(raw.label ? { label: raw.label as string } : {}),
      };
    });
  
    return { version: 1, checks };
  }