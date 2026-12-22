
import { ChallengeEvaluationType } from '../../generated/prisma/client';
import { ChallengeEvaluationResult } from '../evaluation.types';

export interface ChallengeEvaluator {
  readonly type: ChallengeEvaluationType;

  evaluate(
    attemptId: string,
    config: unknown,
  ): Promise<ChallengeEvaluationResult>;
}
