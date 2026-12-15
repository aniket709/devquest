
import { ApiProperty } from '@nestjs/swagger';
import {
  Difficulty,
  ChallengeProgressStatus,
} from 'src/generated/prisma/enums';

export class StartedChallengeDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ enum: Difficulty })
  difficulty: Difficulty;

  @ApiProperty({ example: 50 })
  xpReward: number;

  @ApiProperty({ example: 10 })
  executionTimeoutSeconds: number;
}

export class ChallengeAttemptDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 0 })
  score: number;

  @ApiProperty({ example: false })
  isCompleted: boolean;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty({ type: Date, nullable: true })
  completedAt: Date | null;

  @ApiProperty()
  createdAt: Date;
}

export class ChallengeProgressDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ enum: ChallengeProgressStatus })
  status: ChallengeProgressStatus;

  @ApiProperty({ example: 1 })
  attemptsCount: number;

  @ApiProperty({ example: 0 })
  bestScore: number;

  @ApiProperty({ example: 0 })
  earnedXp: number;

  @ApiProperty()
  startedAt: Date;

  @ApiProperty({ type: Date, nullable: true })
  lastAttemptAt: Date | null;

  @ApiProperty({ type: Date, nullable: true })
  completedAt: Date | null;
}

export class StartChallengeDataDto {
  @ApiProperty({ type: StartedChallengeDto })
  challenge: StartedChallengeDto;

  @ApiProperty({ type: ChallengeAttemptDto })
  attempt: ChallengeAttemptDto;

  @ApiProperty({ type: ChallengeProgressDto })
  progress: ChallengeProgressDto;
}

export class StartChallengeResponseDto {
  @ApiProperty({
    example: 'Challenge started successfully',
  })
  message: string;

  @ApiProperty({ type: StartChallengeDataDto })
  data: StartChallengeDataDto;
}
