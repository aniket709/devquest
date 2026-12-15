-- CreateEnum
CREATE TYPE "ExecutionSessionStatus" AS ENUM ('PROVISIONING', 'READY', 'RUNNING', 'STOPPED', 'FAILED');

-- CreateEnum
CREATE TYPE "CommandExecutionStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "AttemptExecutionSession" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "status" "ExecutionSessionStatus" NOT NULL DEFAULT 'PROVISIONING',
    "containerId" TEXT,
    "lastActivityAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttemptExecutionSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CommandExecution" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "command" TEXT NOT NULL,
    "status" "CommandExecutionStatus" NOT NULL DEFAULT 'QUEUED',
    "queueJobId" TEXT,
    "stdout" TEXT,
    "stderr" TEXT,
    "exitCode" INTEGER,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CommandExecution_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AttemptExecutionSession_attemptId_key" ON "AttemptExecutionSession"("attemptId");

-- CreateIndex
CREATE UNIQUE INDEX "AttemptExecutionSession_containerId_key" ON "AttemptExecutionSession"("containerId");

-- CreateIndex
CREATE INDEX "AttemptExecutionSession_status_idx" ON "AttemptExecutionSession"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CommandExecution_queueJobId_key" ON "CommandExecution"("queueJobId");

-- CreateIndex
CREATE INDEX "CommandExecution_attemptId_status_idx" ON "CommandExecution"("attemptId", "status");

-- CreateIndex
CREATE INDEX "CommandExecution_attemptId_createdAt_idx" ON "CommandExecution"("attemptId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "CommandExecution_attemptId_sequence_key" ON "CommandExecution"("attemptId", "sequence");

-- AddForeignKey
ALTER TABLE "AttemptExecutionSession" ADD CONSTRAINT "AttemptExecutionSession_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ChallengeAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CommandExecution" ADD CONSTRAINT "CommandExecution_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ChallengeAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
