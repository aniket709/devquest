
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class JobMonitoringQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ example: 10, default: 10, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 10;

  @ApiPropertyOptional({
    enum: ['challenge-execution', 'challenge-evaluation'],
  })
  @IsOptional()
  @IsIn(['challenge-execution', 'challenge-evaluation'])
  queueName?: 'challenge-execution' | 'challenge-evaluation';

  @ApiPropertyOptional({
    enum: ['waiting', 'active', 'completed', 'failed', 'delayed'],
  })
  @IsOptional()
  @IsIn(['waiting', 'active', 'completed', 'failed', 'delayed'])
  status?: 'waiting' | 'active' | 'completed' | 'failed' | 'delayed';

  @ApiPropertyOptional({ example: 'user@example.com' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  user?: string;

  @ApiPropertyOptional({ example: 'execution' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    enum: ['createdAt', 'status', 'queueName', 'userEmail'],
    default: 'createdAt',
  })
  @IsOptional()
  @IsIn(['createdAt', 'status', 'queueName', 'userEmail'])
  sortBy: 'createdAt' | 'status' | 'queueName' | 'userEmail' =
    'createdAt';

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
}
