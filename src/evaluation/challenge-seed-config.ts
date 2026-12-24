import { ChallengeEvaluationType } from '../generated/prisma/client';
import { WorkspaceProcessType } from '../execution/workspace/workspace.types';

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

interface ChallengeSeedConfig {
  evaluationType: ChallengeEvaluationType;
  evaluationConfig: JsonValue;
  workspaceConfig: JsonValue;
}


interface SeedFile {
    content: string;
    permissions?: string;
  }
  
  type SeedFileValue = string | SeedFile;
  
 
const workspace = (
  files: Record<string, SeedFileValue> = {},
  directories: string[] = [],
  processes: JsonValue[] = [],
): JsonValue => ({
  version: 1,
  files: Object.entries(files).map(([path, value]) => {
    if (typeof value === 'string') {
      return {
        path,
        content: value,
      };
    }

    return {
      path,
      content: value.content,
      ...(value.permissions
        ? { permissions: value.permissions }
        : {}),
    };
  }),
  directories: directories.map((path) => ({ path })),
  ...(processes.length > 0 ? { processes } : {}),
});

  const fs = (
    checks: JsonValue[],
    files: Record<string, SeedFileValue> = {},
    directories: string[] = [],
  ): ChallengeSeedConfig => ({
    evaluationType: ChallengeEvaluationType.LINUX_FILESYSTEM,
    evaluationConfig: { version: 1, checks },
    workspaceConfig: workspace(files, directories),
  });
  
  const output = (
    checks: JsonValue[],
    files: Record<string, SeedFileValue> = {},
    directories: string[] = [],
  ): ChallengeSeedConfig => ({
    evaluationType: ChallengeEvaluationType.LINUX_COMMAND_OUTPUT,
    evaluationConfig: { version: 1, checks },
    workspaceConfig: workspace(files, directories),
  });
  
  const archive = (
    checks: JsonValue[],
    files: Record<string, SeedFileValue> = {},
    directories: string[] = [],
  ): ChallengeSeedConfig => ({
    evaluationType: ChallengeEvaluationType.LINUX_ARCHIVE,
    evaluationConfig: { version: 1, checks },
    workspaceConfig: workspace(files, directories),
  });
  

  const processCheck = (
    checks: JsonValue[],
    processes: JsonValue[] = [],
  ): ChallengeSeedConfig => ({
    evaluationType: ChallengeEvaluationType.LINUX_PROCESS,
    evaluationConfig: { version: 1, checks },
    workspaceConfig: workspace({}, [], processes),
  });
  
  

export const challengeSeedConfigs: Record<string, ChallengeSeedConfig> = {
  // ==================== BEGINNER ====================

  'print-working-directory': output([
    {
      type: 'STDOUT_EQUALS',
      commandContains: 'pwd',
      expectedValue: '/workspace',
      label: 'Print the current working directory',
    },
  ]),

  'list-directory-files': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'ls',
      expectedValue: 'welcome.txt',
      label: 'List the workspace contents',
    },
  ], {
    'welcome.txt': 'Welcome to DevQuest!\n',
    'notes.txt': '',
  }),

  'show-hidden-files': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'ls',
      expectedValue: '.devquest-hidden',
      label: 'Include hidden files',
    },
  ], {
    '.devquest-hidden': 'This is a hidden file.\n',
    'visible.txt': 'Visible file\n',
  }),

  'create-first-directory': fs([
    { type: 'DIRECTORY_EXISTS', path: 'devquest' },
  ]),

  'create-empty-file': fs([
    { type: 'FILE_EMPTY', path: 'notes.txt' },
  ]),

  'copy-a-file': fs([
    { type: 'FILE_CONTENT_EQUALS', path: 'backup.txt', expectedContent: 'This is the DevQuest source file.\n' },
  ], {
    'source.txt': 'This is the DevQuest source file.\n',
  }),

  'rename-a-file': fs([
    { type: 'FILE_EXISTS', path: 'new-name.txt' },
    { type: 'PATH_NOT_EXISTS', path: 'old-name.txt' },
  ], {
    'old-name.txt': 'Rename this file.\n',
  }),

  'move-file-into-directory': fs([
    { type: 'FILE_EXISTS', path: 'documents/report.txt' },
    { type: 'PATH_NOT_EXISTS', path: 'report.txt' },
  ], {
    'report.txt': 'DevQuest report.\n',
  }, ['documents']),

  'remove-a-file': fs([
    { type: 'PATH_NOT_EXISTS', path: 'unwanted.txt' },
  ], {
    'unwanted.txt': 'This file should be deleted.\n',
  }),

  'read-file-content': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'cat',
      expectedValue: 'Welcome to DevQuest! This is your welcome file.',
    },
  ], {
    'welcome.txt': 'Welcome to DevQuest! This is your welcome file.\n',
  }),

  'view-first-lines': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'head',
      expectedValue: 'ACCESS_LINE_1',
    },
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'head',
      expectedValue: 'ACCESS_LINE_5',
    },
  ], {
    'access.log': [
      'ACCESS_LINE_1',
      'ACCESS_LINE_2',
      'ACCESS_LINE_3',
      'ACCESS_LINE_4',
      'ACCESS_LINE_5',
      'ACCESS_LINE_6',
      'ACCESS_LINE_7',
    ].join('\n') + '\n',
  }),

  'view-last-lines': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'tail',
      expectedValue: 'ACCESS_LINE_7',
    },
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'tail',
      expectedValue: 'ACCESS_LINE_3',
    },
  ], {
    'access.log': [
      'ACCESS_LINE_1',
      'ACCESS_LINE_2',
      'ACCESS_LINE_3',
      'ACCESS_LINE_4',
      'ACCESS_LINE_5',
      'ACCESS_LINE_6',
      'ACCESS_LINE_7',
    ].join('\n') + '\n',
  }),

  'count-file-lines': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'wc',
      expectedValue: '^6\\s+data\\.txt$',
    },
  ], {
    'data.txt': 'one\ntwo\nthree\nfour\nfive\nsix\n',
  }),

  'search-for-a-word': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'grep',
      expectedValue: 'ERROR',
    },
  ], {
    'application.log': 'INFO Started\nERROR Disk full\nINFO Retrying\nERROR Timeout\n',
  }),

  'sort-file-content': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'sort',
      expectedValue: 'Alice[\\s\\S]*Bob[\\s\\S]*Charlie',
    },
  ], {
    'names.txt': 'Charlie\nAlice\nBob\n',
  }),

  'count-unique-lines': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'uniq',
      expectedValue: 'apple[\\s\\S]*banana[\\s\\S]*orange',
    },
  ], {
    'values.txt': 'apple\nbanana\napple\norange\nbanana\n',
  }),

  'create-directory-tree': fs([
    { type: 'DIRECTORY_EXISTS', path: 'projects/devquest/logs' },
  ]),

  'check-file-type': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'file',
      expectedValue: 'ASCII text',
    },
  ], {
    'mystery-file': 'This file contains ordinary readable text.\n',
  }),

  'check-file-size': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'du',
      expectedValue: '[0-9.]+[KMG]?',
    },
  ], {
    'report.txt': 'DevQuest report content.\n',
  }),

  'print-a-message': output([
    {
      type: 'STDOUT_EQUALS',
      commandContains: 'echo',
      expectedValue: 'Welcome to DevQuest',
    },
  ]),

  // ==================== INTERMEDIATE ====================

  'find-files-by-extension': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'find',
      expectedValue: 'application.log',
    },
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'find',
      expectedValue: 'server.log',
    },
  ], {
    'application.log': 'Application log\n',
    'logs/server.log': 'Server log\n',
    'notes.txt': 'Not a log\n',
  }),

  'find-empty-files': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'find',
      expectedValue: 'empty.txt',
    },
  ], {
    'empty.txt': '',
    'non-empty.txt': 'Has content\n',
    'nested/also-empty.txt': '',
  }),

  'find-large-files': output([
    {
      type: 'EXIT_CODE_EQUALS',
      commandContains: 'find',
      expectedValue: 0,
    },
  ]),

  'recursive-text-search': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'grep',
      expectedValue: 'TODO',
    },
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'grep',
      expectedValue: 'src/task.txt',
    },
  ], {
    'src/task.txt': 'TODO: finish evaluation\n',
    'docs/notes.txt': 'TODO: write documentation\n',
    'readme.md': 'TODO should not be searched here\n',
  }),

  'replace-text-in-output': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'sed',
      expectedValue: 'production',
    },
    {
      type: 'STDOUT_REGEX',
      commandContains: 'sed',
      expectedValue: '^(?!.*development).*$',
    },
  ], {
    'config.txt': 'environment=development\nmode=development\n',
  }),

  'extract-a-column': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'cut',
      expectedValue: 'alice[\\s\\S]*bob[\\s\\S]*charlie',
    },
  ], {
    'users.csv': '1,alice,admin\n2,bob,user\n3,charlie,editor\n',
  }),

  'count-error-occurrences': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'grep',
      expectedValue: '^2$',
    },
  ], {
    'application.log': 'ERROR First\nINFO Normal\nERROR Second\nWARN Other\n',
  }),

  'filter-and-sort-numbers': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'sort',
      expectedValue: '2[\\s\\S]*5[\\s\\S]*10[\\s\\S]*25[\\s\\S]*100',
    },
  ], {
    'numbers.txt': '25\n2\n100\n10\n5\n',
  }),

  'set-file-permissions': fs([
    { type: 'FILE_PERMISSIONS', path: 'script.sh', expectedPermissions: '754' },
  ], {
    'script.sh': '#!/bin/sh\necho DevQuest\n',
  }),

  'set-symbolic-permissions': fs([
    { type: 'FILE_PERMISSIONS', path: 'shared.txt', expectedPermissions: '644' },
  ], {
    'shared.txt': {
      content: 'Shared file\n',
      permissions: '666',
    },
  }),

  'inspect-file-permissions': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'ls',
      expectedValue: 'secure.txt',
    },
    {
      type: 'STDOUT_REGEX',
      commandContains: 'stat',
      expectedValue: '640',
    },
  ], {
    'secure.txt': {
        content: 'Confidential DevQuest data\n',
        permissions: '640',
      },
  }),

  'create-symbolic-link': fs([
    { type: 'SYMLINK_EXISTS', path: 'current-report.txt' },
  ], {
    'report.txt': 'Current report\n',
  }),

  'create-tar-archive': archive([
    {
      type: 'TAR_CONTAINS_PATH',
      archivePath: 'project.tar',
      expectedEntry: 'project',
    },
  ], {
    'project/README.txt': 'DevQuest project\n',
    'project/main.txt': 'Project source\n',
  }),

  'extract-tar-archive': fs([
    { type: 'FILE_EXISTS', path: 'restored/backup.txt' },
  ], {
    'backup-source/backup.txt': 'Restored archive content\n',
  }, ['restored']),

  'compress-a-file': archive([
    { type: 'GZIP_VALID', archivePath: 'access.log.gz' },
  ], {
    'access.log': 'GET / 200\nGET /about 200\n',
  }),

  'inspect-running-processes': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'ps',
      expectedValue: 'PID[\\s\\S]*COMMAND',
    },
  ]),


  'find-a-process': processCheck(
    [
      {
        type: 'PROCESS_NAME_RUNNING',
        processName: 'nginx',
        label: 'Find the nginx process',
      },
    ],
    [
      {
        type: WorkspaceProcessType.NAMED_SLEEP,
        name: 'nginx',
      },
    ],
  ),
  

  'check-disk-space': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'df',
      expectedValue: 'Filesystem[\\s\\S]*Use%',
    },
  ]),

  'check-directory-size': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'du',
      expectedValue: '[0-9.]+[KMG]?',
    },
  ], {
    'logs/app.log': 'Application log data\n',
    'logs/access.log': 'Access log data\n',
  }),

  'compare-two-files': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'diff',
      expectedValue: 'original line',
    },
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'diff',
      expectedValue: 'modified line',
    },
  ], {
    'original.txt': 'same line\noriginal line\n',
    'modified.txt': 'same line\nmodified line\n',
  }),

  // ==================== ADVANCED ====================

  'find-and-list-executable-files': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'find',
      expectedValue: 'script.sh',
    },
  ], {
    'script.sh': {
      content: '#!/bin/sh\necho executable\n',
      permissions: '755',
    },
    'notes.txt': 'Not executable\n',
  }),

  'find-and-count-by-extension': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'find',
      expectedValue: '^3$',
    },
  ], {
    'one.log': 'one\n',
    'two.log': 'two\n',
    'logs/three.log': 'three\n',
    'notes.txt': 'not a log\n',
  }),

  'find-recently-modified-files': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'find',
      expectedValue: 'recent.txt',
    },
  ], {
    'recent.txt': 'Created for the recent-file challenge\n',
  }),

  'find-files-and-execute-command': fs([
    { type: 'PATH_NOT_EXISTS', path: 'workspace/remove.tmp' },
    { type: 'FILE_EXISTS', path: 'workspace/keep.txt' },
  ], {
    'workspace/remove.tmp': 'Delete this temporary file\n',
    'workspace/keep.txt': 'Keep this file\n',
  }, ['workspace']),

  'analyze-log-status-codes': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'awk',
      expectedValue: '200',
    },
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'awk',
      expectedValue: '404',
    },
  ], {
    'access.log': [
      '127.0.0.1 - - "GET / 200"',
      '127.0.0.1 - - "GET /missing 404"',
      '127.0.0.1 - - "GET /about 200"',
      '127.0.0.1 - - "GET /bad 500"',
      '127.0.0.1 - - "GET /missing 404"',
    ].join('\n') + '\n',
  }),

  'find-most-common-words': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'sort',
      expectedValue: 'linux',
    },
  ], {
    'article.txt': 'Linux is powerful. Linux is flexible. DevQuest teaches Linux commands. Practice makes Linux easier.\n',
  }),

  'extract-duplicate-lines': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'uniq',
      expectedValue: 'duplicate',
    },
  ], {
    'records.txt': 'alpha\nduplicate\nbeta\nduplicate\nalpha\n',
  }),

  'merge-and-sort-files': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'sort',
      expectedValue: 'apple[\\s\\S]*banana[\\s\\S]*cherry[\\s\\S]*orange',
    },
  ], {
    'alpha.txt': 'apple\ncherry\n',
    'beta.txt': 'banana\norange\n',
  }),

  'set-directory-permissions': fs([
    { type: 'FILE_PERMISSIONS', path: 'private-data', expectedPermissions: '700' },
  ], {}, ['private-data']),

  'configure-umask': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'umask',
      expectedValue: '0027',
    },
  ]),

  'set-sticky-bit': fs([
    { type: 'FILE_PERMISSIONS', path: 'shared', expectedPermissions: '1777' },
  ], {}, ['shared']),

  'create-hard-link': fs([
    { type: 'FILE_EXISTS', path: 'report-copy.txt' },
    { type: 'FILE_CONTENT_EQUALS', path: 'report-copy.txt', expectedContent: 'DevQuest hard-link source\n' },
  ], {
    'report.txt': 'DevQuest hard-link source\n',
  }),

  'create-compressed-archive': archive([
    {
      type: 'TAR_GZIP_CONTAINS_PATH',
      archivePath: 'project-backup.tar.gz',
      expectedEntry: 'project',
    },
  ], {
    'project/README.txt': 'Project archive content\n',
    'project/src/main.txt': 'Main source\n',
  }),

  'archive-with-exclusions': archive([
    {
      type: 'TAR_GZIP_CONTAINS_PATH',
      archivePath: 'project.tar.gz',
      expectedEntry: 'project',
    },
    {
      type: 'TAR_GZIP_NOT_CONTAINS_PATH',
      archivePath: 'project.tar.gz',
      expectedEntry: 'project/debug.log',
    },
  ], {
    'project/README.txt': 'Project documentation\n',
    'project/app.txt': 'Application source\n',
    'project/debug.log': 'This log should be excluded\n',
  }),

  'inspect-largest-directories': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'du',
      expectedValue: '[0-9.]+[KMG]?',
    },
  ], {
    'workspace/small/a.txt': 'small\n',
    'workspace/medium/b.txt': 'medium content\n',
    'workspace/large/c.txt': 'larger content\n',
  }, ['workspace/small', 'workspace/medium', 'workspace/large']),

  'inspect-process-tree': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'ps',
      expectedValue: 'PID[\\s\\S]*PPID',
    },
  ]),

 
'terminate-a-process': processCheck(
  [
    {
      type: 'PID_FILE_PROCESS_STOPPED',
      pidFile: 'target.pid',
      label: 'The target process must be stopped',
    },
  ],
  [
    {
      type: WorkspaceProcessType.PID_SLEEP,
      pidFile: 'target.pid',
    },
  ],
),


 
'find-process-by-port': processCheck(
  [
    {
      type: 'PORT_LISTENING',
      port: 8080,
      label: 'Find the process listening on TCP port 8080',
    },
  ],
  [
    {
      type: WorkspaceProcessType.TCP_LISTENER,
      port: 8080,
    },
  ],
),


  'analyze-file-differences': output([
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'diff',
      expectedValue: 'before line',
    },
    {
      type: 'STDOUT_CONTAINS',
      commandContains: 'diff',
      expectedValue: 'after line',
    },
  ], {
    'before.conf': 'same=value\nbefore line\n',
    'after.conf': 'same=value\nafter line\n',
  }),

  'search-with-regular-expressions': output([
    {
      type: 'STDOUT_REGEX',
      commandContains: 'grep',
      expectedValue: '192\\.168\\.1\\.10[\\s\\S]*10\\.0\\.0\\.1',
    },
  ], {
    'contacts.txt': [
      'Alice 192.168.1.10',
      'Bob 10.0.0.1',
      'Invalid 999.999.999.999',
      'Charlie 172.16.0.5',
    ].join('\n') + '\n',
  }),
};