
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Difficulty } from '../../generated/prisma/client';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MaxLength,
} from 'class-validator';

export enum ChallengeCompletionFilter {
  NOT_STARTED = 'NOT_STARTED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
}

export enum ChallengeSortBy {
  NEWEST = 'NEWEST',
  XP_ASC = 'XP_ASC',
  XP_DESC = 'XP_DESC',
  TITLE = 'TITLE',
}

export class GetChallengesQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @ApiPropertyOptional({ enum: Difficulty })
  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;

  @ApiPropertyOptional({
    description: 'Filter by challenge category ID',
  })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiPropertyOptional({
    description: 'Search challenge title',
    example: 'process',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    enum: ChallengeCompletionFilter,
  })
  @IsOptional()
  @IsEnum(ChallengeCompletionFilter)
  completionStatus?: ChallengeCompletionFilter;

  @ApiPropertyOptional({
    enum: ChallengeSortBy,
    default: ChallengeSortBy.NEWEST,
  })
  @IsOptional()
  @IsEnum(ChallengeSortBy)
  sortBy: ChallengeSortBy = ChallengeSortBy.NEWEST;
}
