
import {
    FilesystemCheck,
    FilesystemCheckType,
    LinuxFilesystemEvaluationConfig,
  } from './evaluation.types';
  
  const MAX_CHECKS = 20;
  const MAX_PATH_LENGTH = 256;
  const MAX_CONTENT_LENGTH = 65536;
  
  const ALLOWED_CHECK_TYPES = new Set<string>(
    Object.values(FilesystemCheckType),
  );
  
  function isRecord(
    value: unknown,
  ): value is Record<string, unknown> {
    return (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value)
    );
  }
  
  function validatePath(path: unknown): path is string {
    if (
      typeof path !== 'string' ||
      path.length === 0 ||
      path.length > MAX_PATH_LENGTH ||
      path.startsWith('/') ||
      path.includes('\0')
    ) {
      return false;
    }
  
    const segments = path.split('/');
  
    return segments.every(
      (segment) =>
        segment.length > 0 &&
        segment !== '.' &&
        segment !== '..',
    );
  }
  
  function validateCheck(
    value: unknown,
    index: number,
  ): FilesystemCheck {
    if (!isRecord(value)) {
      throw new Error(`Check ${index} must be an object`);
    }
  
    const { type, path, expectedContent, expectedPermissions } =
      value;
  
    if (
      typeof type !== 'string' ||
      !ALLOWED_CHECK_TYPES.has(type)
    ) {
      throw new Error(`Check ${index} has an unsupported type`);
    }
  
    if (!validatePath(path)) {
      throw new Error(`Check ${index} has an invalid path`);
    }
  
    const checkType = type as FilesystemCheckType;
  
    const allowedKeys = ['type', 'path'];
  
    if (checkType === FilesystemCheckType.FILE_CONTENT_EQUALS) {
      allowedKeys.push('expectedContent');
  
      if (
        typeof expectedContent !== 'string' ||
        expectedContent.length > MAX_CONTENT_LENGTH
      ) {
        throw new Error(
          `Check ${index} requires valid expectedContent`,
        );
      }
    } else if (
      checkType === FilesystemCheckType.FILE_PERMISSIONS
    ) {
      allowedKeys.push('expectedPermissions');
  
      if (
        typeof expectedPermissions !== 'string' ||
        !/^[0-7]{3,4}$/.test(expectedPermissions)
      ) {
        throw new Error(
          `Check ${index} requires valid expectedPermissions`,
        );
      }
    }
  
    for (const key of Object.keys(value)) {
      if (!allowedKeys.includes(key)) {
        throw new Error(
          `Check ${index} contains unsupported property: ${key}`,
        );
      }
    }
  
    return {
      type: checkType,
      path,
      ...(checkType === FilesystemCheckType.FILE_CONTENT_EQUALS
        ? { expectedContent: expectedContent as string }
        : {}),
      ...(checkType === FilesystemCheckType.FILE_PERMISSIONS
        ? { expectedPermissions: expectedPermissions as string }
        : {}),
    };
  }
  
  export function validateLinuxFilesystemConfig(
    config: unknown,
  ): LinuxFilesystemEvaluationConfig {
    if (!isRecord(config)) {
      throw new Error('Evaluation config must be an object');
    }
  
    if (config.version !== 1) {
      throw new Error('Unsupported evaluation config version');
    }
  
    if (!Array.isArray(config.checks)) {
      throw new Error('Evaluation checks must be an array');
    }
  
    if (
      config.checks.length === 0 ||
      config.checks.length > MAX_CHECKS
    ) {
      throw new Error(
        `Evaluation must contain between 1 and ${MAX_CHECKS} checks`,
      );
    }
  
    for (const key of Object.keys(config)) {
      if (key !== 'version' && key !== 'checks') {
        throw new Error(
          `Unsupported evaluation config property: ${key}`,
        );
      }
    }
  
    return {
      version: 1,
      checks: config.checks.map((check, index) =>
        validateCheck(check, index),
      ),
    };
  }
  