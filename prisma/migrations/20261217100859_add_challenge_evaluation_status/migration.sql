-- CreateEnum
CREATE TYPE "ChallengeEvaluationStatus" AS ENUM ('NOT_SUBMITTED', 'QUEUED', 'RUNNING', 'PASSED', 'FAILED');

-- AlterTable
ALTER TABLE "ChallengeAttempt" ADD COLUMN     "evaluationCompletedAt" TIMESTAMP(3),
ADD COLUMN     "evaluationResult" JSONB,
ADD COLUMN     "evaluationStatus" "ChallengeEvaluationStatus" NOT NULL DEFAULT 'NOT_SUBMITTED',
ADD COLUMN     "evaluationSubmittedAt" TIMESTAMP(3);
