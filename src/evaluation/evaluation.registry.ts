
import { BadRequestException, Inject, Injectable } from '@nestjs/common';

import { ChallengeEvaluationType } from '../generated/prisma/client';
import { ChallengeEvaluator } from './interfaces/challenge-evaluator.interface';

export const CHALLENGE_EVALUATORS = 'CHALLENGE_EVALUATORS';

@Injectable()
export class EvaluationRegistry {
  constructor(
    @Inject(CHALLENGE_EVALUATORS)
    private readonly evaluators: ChallengeEvaluator[],
  ) {}

  getEvaluator(type: ChallengeEvaluationType): ChallengeEvaluator {
    const evaluator = this.evaluators.find(
      (item) => item.type === type,
    );

    if (!evaluator) {
      throw new BadRequestException(
        `No evaluator registered for evaluation type: ${type}`,
      );
    }

    return evaluator;
  }
}
