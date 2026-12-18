-- CreateEnum
CREATE TYPE "ChallengeEvaluationType" AS ENUM ('LINUX_FILESYSTEM', 'NONE');

-- AlterTable
ALTER TABLE "Challenge" ADD COLUMN     "evaluationConfig" JSONB,
ADD COLUMN     "evaluationType" "ChallengeEvaluationType" NOT NULL DEFAULT 'NONE';
