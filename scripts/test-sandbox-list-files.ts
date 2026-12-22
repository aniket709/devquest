
import { DockerSandboxAdapter } from '../src/execution/sandbox/docker-sandbox.adapter';

async function main() {
  const adapter = new DockerSandboxAdapter();

  const attemptId = `filesystem-audit-${Date.now()}`;

  let sandboxId: string | undefined;

  try {
    // 1. Create a real Docker sandbox
    const session = await adapter.createSession(attemptId);
    sandboxId = session.sandboxId;

    console.log('Sandbox created:', sandboxId);

    // 2. Create test filesystem structures
    const command = `
      set -e
      mkdir -p audit/sub/nested
      printf 'hello-devquest' > audit/sub/data.txt
      touch audit/empty.txt
      chmod 640 audit/sub/data.txt
      ln -s sub/data.txt audit/current.txt
      ln audit/sub/data.txt audit/sub/data-hard.txt
      mkdir -p audit/projects/devquest/logs
    `;

    const execution = await adapter.executeCommand(
      sandboxId,
      command,
      { timeoutMs: 10000 },
    );

    if (execution.exitCode !== 0) {
      throw new Error(`Setup failed: ${execution.stderr}`);
    }

    console.log('Test filesystem created.');

    // 3. Recursively inspect the workspace
    const entries = await adapter.listFiles(sandboxId, '.');

    console.log('\nFilesystem entries:');
    console.table(entries);

    // 4. Verify important entries
    const find = (path: string) =>
      entries.find((entry) => entry.path === path);

    const dataFile = find('audit/sub/data.txt');
    const emptyFile = find('audit/empty.txt');
    const symlink = find('audit/current.txt');
    const symlinkInspection = await adapter.inspectPath(
        sandboxId,
        'audit/current.txt',
      );
      
      console.log('\nSymbolic link inspection:', symlinkInspection);
      
      if (
        symlinkInspection.type !== 'SYMLINK' ||
        symlinkInspection.linkTarget !== 'sub/data.txt'
      ) {
        throw new Error('inspectPath symbolic link target verification failed');
      }
      
    const hardLink = find('audit/sub/data-hard.txt');
    const nestedDirectory = find('audit/projects/devquest/logs');

    if (!dataFile || dataFile.type !== 'FILE') {
      throw new Error('Regular file inspection failed');
    }

    if (!emptyFile || emptyFile.size !== 0) {
      throw new Error('Empty file inspection failed');
    }

    if (dataFile.permissions !== '640') {
      throw new Error('File permission inspection failed');
    }

    if (!symlink || symlink.type !== 'SYMLINK') {
      throw new Error('Symbolic link inspection failed');
    }

    if (symlink.linkTarget !== 'sub/data.txt') {
      throw new Error('Symbolic link target inspection failed');
    }

    if (!hardLink || hardLink.inode !== dataFile.inode) {
      throw new Error('Hard link inode verification failed');
    }

    if (!nestedDirectory || nestedDirectory.type !== 'DIRECTORY') {
      throw new Error('Nested directory inspection failed');
    }

    // Verify current working directory consistency.
const cdResult = await adapter.executeCommand(
    sandboxId,
    'cd audit',
    { timeoutMs: 10000 },
  );
  
  if (cdResult.exitCode !== 0) {
    throw new Error(`Failed to change directory: ${cdResult.stderr}`);
  }
  
  const currentFile = await adapter.inspectPath(
    sandboxId,
    'sub/data.txt',
  );
  
  if (
    !currentFile.exists ||
    currentFile.type !== 'FILE' ||
    currentFile.content !== 'hello-devquest'
  ) {
    throw new Error('inspectPath failed to respect current working directory');
  }
  
  const currentEntries = await adapter.listFiles(sandboxId, '.');
  
  if (!currentEntries.some((entry) => entry.path === 'sub/data.txt')) {
    throw new Error('listFiles failed to respect current working directory');
  }
  
  console.log('Current working directory tests passed.');



    console.log('\nALL FILESYSTEM TESTS PASSED');
  } finally {
    if (sandboxId) {
      await adapter.destroySession(sandboxId);
      console.log('Test sandbox cleaned up.');
    }
  }
}

main().catch((error) => {
  console.error('TEST FAILED:', error);
  process.exitCode = 1;
});
