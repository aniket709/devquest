import { ApiProperty } from '@nestjs/swagger';

export class DashboardStatsDto {
  @ApiProperty({ example: 1250 })
  totalXp: number;

  @ApiProperty({ example: 18 })
  totalSolved: number;

  @ApiProperty({ example: 85 })
successRate: number;

@ApiProperty({ example: 12 })
activeStreak: number;

@ApiProperty({ example: 24 })
leaderboardRank: number;
}

export class DashboardDifficultyStatsDto {
  @ApiProperty({ example: 10 })
  beginner: number;

  @ApiProperty({ example: 6 })
  intermediate: number;

  @ApiProperty({ example: 2 })
  advanced: number;
}

export class SolvedChallengeDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({
    enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'],
  })
  difficulty: string;

  @ApiProperty({ example: 50 })
  xpReward: number;

  @ApiProperty({ type: String, format: 'date-time' })
  completedAt: Date;
}

export class DashboardPlayerDto {
    @ApiProperty({ example: 1250 })
    totalXp: number;
  
    @ApiProperty({ example: 3 })
    level: number;
  
    @ApiProperty({ example: 250 })
    currentLevelXp: number;
  
    @ApiProperty({ example: 500 })
    nextLevelXp: number;
  
    @ApiProperty({ example: 250 })
    xpToNextLevel: number;
  }

export class DashboardModuleDto {
    @ApiProperty()
    id: string;
  
    @ApiProperty()
    name: string;
  
    @ApiProperty()
    slug: string;
  
    @ApiProperty({ example: 20 })
    totalChallenges: number;
  
    @ApiProperty({ example: 12 })
    completedChallenges: number;
  
    @ApiProperty({ example: 8 })
    remainingChallenges: number;
  
    @ApiProperty({ example: 60 })
    completionPercentage: number;
  }

export class DashboardResponseDto {
  @ApiProperty({ type: DashboardStatsDto })
  stats: DashboardStatsDto;

  @ApiProperty({ type: DashboardDifficultyStatsDto })
  difficultyStats: DashboardDifficultyStatsDto;

  @ApiProperty({ type: [SolvedChallengeDto] })
  solvedChallenges: SolvedChallengeDto[];

  @ApiProperty({ type: DashboardPlayerDto })
  player: DashboardPlayerDto; 
  @ApiProperty({ type: [DashboardModuleDto] })
modules: DashboardModuleDto[];
}


