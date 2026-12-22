
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from '../src/generated/prisma/client';
import { challengeSeedConfigs } from '../src/evaluation/challenge-seed-config';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const categories = [
  {
    name: 'Linux Fundamentals',
    slug: 'linux-fundamentals',
    description: 'Basic Linux commands and terminal navigation.',
    sortOrder: 1,
  },
  {
    name: 'Filesystem',
    slug: 'filesystem',
    description: 'Files, directories, paths, and links.',
    sortOrder: 2,
  },
  {
    name: 'Permissions',
    slug: 'permissions',
    description: 'Linux file permissions and ownership concepts.',
    sortOrder: 3,
  },
  {
    name: 'Text Processing',
    slug: 'text-processing',
    description: 'Searching, filtering, and transforming text.',
    sortOrder: 4,
  },
  {
    name: 'Process Management',
    slug: 'process-management',
    description: 'Inspecting and managing Linux processes.',
    sortOrder: 5,
  },
  {
    name: 'Archives and Storage',
    slug: 'archives-storage',
    description: 'Archives, compression, and disk usage.',
    sortOrder: 6,
  },
] as const;

// Each entry: slug, title, category slug, description, instructions
const easy = [
  ['print-working-directory', 'Find Your Current Location', 'linux-fundamentals', 'Learn how to identify your current working directory.', 'Display the absolute path of your current working directory.'],
  ['list-directory-files', 'List Directory Contents', 'linux-fundamentals', 'Learn to inspect files and directories.', 'List the files and directories in the current directory.'],
  ['show-hidden-files', 'Reveal Hidden Files', 'linux-fundamentals', 'Explore hidden files in Linux.', 'Display all files in the current directory, including hidden files.'],
  ['create-first-directory', 'Create Your First Directory', 'filesystem', 'Practice creating directories.', 'Create a directory named devquest in the current working directory.'],
  ['create-empty-file', 'Create an Empty File', 'filesystem', 'Learn to create files from the terminal.', 'Create an empty file named notes.txt in the current directory.'],
  ['copy-a-file', 'Copy a File', 'filesystem', 'Practice copying files.', 'Copy source.txt to a new file named backup.txt in the current directory.'],
  ['rename-a-file', 'Rename a File', 'filesystem', 'Learn how to rename files.', 'Rename old-name.txt to new-name.txt in the current directory.'],
  ['move-file-into-directory', 'Move a File', 'filesystem', 'Practice moving files between directories.', 'Move report.txt into the directory named documents.'],
  ['remove-a-file', 'Remove a File', 'filesystem', 'Learn to remove a file.', 'Delete the file named unwanted.txt from the current directory.'],
  ['read-file-content', 'Read a File', 'linux-fundamentals', 'Inspect the contents of a text file.', 'Display the complete contents of welcome.txt in the terminal.'],
  ['view-first-lines', 'Read the Beginning of a File', 'text-processing', 'Learn to inspect the beginning of large files.', 'Display the first 5 lines of access.log.'],
  ['view-last-lines', 'Read the End of a File', 'text-processing', 'Learn to inspect the end of a file.', 'Display the last 5 lines of access.log.'],
  ['count-file-lines', 'Count Lines in a File', 'text-processing', 'Practice counting lines.', 'Display the number of lines in data.txt.'],
  ['search-for-a-word', 'Search for a Word', 'text-processing', 'Find matching text in a file.', 'Find all lines containing the word ERROR in application.log.'],
  ['sort-file-content', 'Sort File Contents', 'text-processing', 'Learn to sort text.', 'Display the lines of names.txt in alphabetical order. Do not modify the original file.'],
  ['count-unique-lines', 'Find Unique Lines', 'text-processing', 'Practice identifying duplicate lines.', 'Display the unique lines from values.txt. The original file must remain unchanged.'],
  ['create-directory-tree', 'Create Nested Directories', 'filesystem', 'Create a directory hierarchy.', 'Create the nested directory path projects/devquest/logs.'],
  ['check-file-type', 'Identify a File Type', 'linux-fundamentals', 'Learn to identify file formats.', 'Identify the file type of mystery-file.'],
  ['check-file-size', 'Check File Size', 'archives-storage', 'Inspect the size of a file.', 'Display the human-readable size of report.txt.'],
  ['print-a-message', 'Print a Terminal Message', 'linux-fundamentals', 'Practice terminal output.', 'Print the exact text Welcome to DevQuest in the terminal.'],
] as const;

const moderate = [
  ['find-files-by-extension', 'Find Files by Extension', 'filesystem', 'Search a directory tree by filename pattern.', 'Find every file ending in .log under the current directory and its subdirectories.'],
  ['find-empty-files', 'Locate Empty Files', 'filesystem', 'Use file metadata to locate empty files.', 'Find all regular files with a size of zero bytes under the current directory.'],
  ['find-large-files', 'Find Large Files', 'filesystem', 'Search files by size.', 'Find regular files larger than 1 megabyte under the current directory.'],
  ['recursive-text-search', 'Search Recursively', 'text-processing', 'Search for text across multiple files.', 'Find every occurrence of the word TODO in .txt files under the current directory and its subdirectories.'],
  ['replace-text-in-output', 'Replace Text in Output', 'text-processing', 'Transform text without changing the source file.', 'Display the contents of config.txt with every occurrence of development replaced by production. Do not modify config.txt.'],
  ['extract-a-column', 'Extract a Column', 'text-processing', 'Extract selected fields from structured text.', 'Display only the second comma-separated field from every line in users.csv.'],
  ['count-error-occurrences', 'Count Error Occurrences', 'text-processing', 'Combine search and counting operations.', 'Count how many lines in application.log contain the word ERROR.'],
  ['filter-and-sort-numbers', 'Filter and Sort Numbers', 'text-processing', 'Build a text-processing pipeline.', 'Display the numeric values from numbers.txt in ascending numerical order.'],
  ['set-file-permissions', 'Set File Permissions', 'permissions', 'Practice numeric permission modes.', 'Set script.sh so the owner can read, write, and execute it, while the group and others can only read it.'],
  ['set-symbolic-permissions', 'Use Symbolic Permissions', 'permissions', 'Modify permissions using symbolic notation.', 'Remove write permission for group and others from shared.txt without changing other permissions.'],
  ['inspect-file-permissions', 'Inspect File Permissions', 'permissions', 'Read permission information.', 'Display the detailed permission information for secure.txt.'],
  ['create-symbolic-link', 'Create a Symbolic Link', 'filesystem', 'Understand symbolic links.', 'Create a symbolic link named current-report.txt pointing to report.txt.'],
  ['create-tar-archive', 'Create a Tar Archive', 'archives-storage', 'Bundle multiple files into an archive.', 'Create an uncompressed archive named project.tar containing the directory project.'],
  ['extract-tar-archive', 'Extract a Tar Archive', 'archives-storage', 'Practice extracting archives.', 'Extract backup.tar into a directory named restored.'],
  ['compress-a-file', 'Compress a File', 'archives-storage', 'Use gzip compression.', 'Compress the file access.log using gzip.'],
  ['inspect-running-processes', 'Inspect Running Processes', 'process-management', 'View process information.', 'Display a detailed list of currently running processes.'],
  ['find-a-process', 'Find a Process', 'process-management', 'Search process information.', 'Find the process entry whose command name is nginx.'],
  ['check-disk-space', 'Check Disk Space', 'archives-storage', 'Inspect filesystem capacity.', 'Display mounted filesystem disk usage in human-readable format.'],
  ['check-directory-size', 'Measure Directory Size', 'archives-storage', 'Inspect directory storage usage.', 'Display the total human-readable disk usage of the directory logs.'],
  ['compare-two-files', 'Compare Two Files', 'text-processing', 'Identify differences between files.', 'Display the line-by-line differences between original.txt and modified.txt.'],
] as const;

const difficult = [
  ['find-and-list-executable-files', 'Find Executable Files', 'filesystem', 'Combine file search with permission-based filtering.', 'Find all regular files with at least one executable permission bit under the current directory.'],
  ['find-and-count-by-extension', 'Count Files by Extension', 'filesystem', 'Combine recursive search and aggregation.', 'Count the number of .log files under the current directory and all its subdirectories.'],
  ['find-recently-modified-files', 'Find Recently Modified Files', 'filesystem', 'Search files using modification time.', 'Find regular files modified within the last 24 hours under the current directory.'],
  ['find-files-and-execute-command', 'Run an Action on Matching Files', 'filesystem', 'Use find to perform an action on matching files.', 'Find all .tmp files under the directory workspace and delete only those matching files.'],
  ['analyze-log-status-codes', 'Analyze Log Status Codes', 'text-processing', 'Extract and aggregate fields from logs.', 'From access.log, count how many times each HTTP status code appears. Display the results grouped by status code.'],
  ['find-most-common-words', 'Find the Most Common Words', 'text-processing', 'Build a multi-stage text-processing pipeline.', 'From article.txt, display the 5 most frequently occurring words, ignoring letter case.'],
  ['extract-duplicate-lines', 'Identify Duplicate Lines', 'text-processing', 'Combine sorting and duplicate detection.', 'Display only lines that occur more than once in records.txt.'],
  ['merge-and-sort-files', 'Merge Multiple Files', 'text-processing', 'Combine multiple text sources.', 'Combine alpha.txt and beta.txt and display all lines in alphabetical order without modifying either source file.'],
  ['set-directory-permissions', 'Secure a Directory', 'permissions', 'Apply precise directory access rules.', 'Set the directory private-data so only its owner has read, write, and execute permissions.'],
  ['configure-umask', 'Configure Default Permissions', 'permissions', 'Understand default permission masks.', 'Set the current shell umask so newly created files default to 640 and directories default to 750.'],
  ['set-sticky-bit', 'Configure a Shared Directory', 'permissions', 'Understand special permission bits.', 'Set the sticky bit on the directory shared so users cannot delete files owned by other users.'],
  ['create-hard-link', 'Create a Hard Link', 'filesystem', 'Understand inode-based links.', 'Create a hard link named report-copy.txt pointing to report.txt. Both names must refer to the same inode.'],
  ['create-compressed-archive', 'Create a Compressed Archive', 'archives-storage', 'Combine archiving and compression.', 'Create a gzip-compressed tar archive named project-backup.tar.gz containing the directory project.'],
  ['archive-with-exclusions', 'Archive While Excluding Files', 'archives-storage', 'Control archive contents with exclusion patterns.', 'Create project.tar.gz from the project directory while excluding all .log files.'],
  ['inspect-largest-directories', 'Find the Largest Directories', 'archives-storage', 'Analyze disk usage and sort results.', 'Display the 5 largest immediate subdirectories inside workspace, ordered from largest to smallest.'],
  ['inspect-process-tree', 'Inspect the Process Tree', 'process-management', 'Understand parent-child process relationships.', 'Display the process hierarchy in a tree format.'],
  ['terminate-a-process', 'Terminate a Process Safely', 'process-management', 'Practice process signals.', 'Send the TERM signal to the process whose PID is stored in target.pid. Do not use a force-kill signal.'],
  ['find-process-by-port', 'Find a Process by Port', 'process-management', 'Inspect network-related process usage.', 'Identify the process listening on TCP port 8080.'],
  ['analyze-file-differences', 'Generate a Unified Diff', 'text-processing', 'Produce a patch-style comparison.', 'Display the differences between before.conf and after.conf in unified diff format.'],
  ['search-with-regular-expressions', 'Search with Regular Expressions', 'text-processing', 'Use regular expressions for structured matching.', 'From contacts.txt, display lines containing valid-looking IPv4 addresses.'],
] as const;

async function main() {
  console.log('Seeding challenge categories...');

  const categoryIds = new Map<string, string>();

  for (const category of categories) {
    const savedCategory = await prisma.challengeCategory.upsert({
      where: { slug: category.slug },
      update: {
        name: category.name,
        description: category.description,
        sortOrder: category.sortOrder,
        isPublished: true,
      },
      create: {
        ...category,
        isPublished: true,
      },
    });

    categoryIds.set(category.slug, savedCategory.id);
  }

  const groups = [
    { difficulty: 'BEGINNER' as const, xpReward: 50, problems: easy },
    { difficulty: 'INTERMEDIATE' as const, xpReward: 100, problems: moderate },
    { difficulty: 'ADVANCED' as const, xpReward: 150, problems: difficult },
  ];

  let createdOrUpdated = 0;

  for (const group of groups) {
    for (let index = 0; index < group.problems.length; index++) {
      const [slug, title, categorySlug, description, instructions] =
        group.problems[index];

      const categoryId = categoryIds.get(categorySlug);

      const challengeConfig = challengeSeedConfigs[slug];

      if (!challengeConfig) {
        throw new Error(
          `Evaluation configuration missing for challenge: ${slug}`,
        );
      }
      if (!categoryId) {
        throw new Error(`Category not found: ${categorySlug}`);
      }

      await prisma.challenge.upsert({
        where: { slug },
        update: {
          title,
          description,
          instructions,
          difficulty: group.difficulty,
          categoryId,
          xpReward: group.xpReward,
          sortOrder: index + 1,
          executionTimeoutSeconds: 10,
          isPublished: true,

          evaluationType: challengeConfig.evaluationType,
evaluationConfig:
  challengeConfig.evaluationConfig as Prisma.InputJsonValue,
workspaceConfig:
  challengeConfig.workspaceConfig as Prisma.InputJsonValue,
          
        },
        create: {
          slug,
          title,
          description,
          instructions,
          difficulty: group.difficulty,
          categoryId,
          xpReward: group.xpReward,
          sortOrder: index + 1,
          executionTimeoutSeconds: 10,
          isPublished: true,

          evaluationType: challengeConfig.evaluationType,
evaluationConfig:
  challengeConfig.evaluationConfig as Prisma.InputJsonValue,
workspaceConfig:
  challengeConfig.workspaceConfig as Prisma.InputJsonValue,
        },
      });

      createdOrUpdated++;
    }
  }

  console.log(`Seed completed: ${categories.length} categories.`);
  console.log(`Seed completed: ${createdOrUpdated} challenges.`);
  console.log('Beginner: 20 | Intermediate: 20 | Advanced: 20');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
