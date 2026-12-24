
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class DockerMonitoringQueryDto {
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
    example: 'aniket',
    description: 'Search container name, ID, attempt ID, user name or email',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    enum: ['running', 'stopped', 'all'],
    default: 'all',
  })
  @IsOptional()
  @IsIn(['running', 'stopped', 'all'])
  state: 'running' | 'stopped' | 'all' = 'all';

  @ApiPropertyOptional({ example: 10, description: 'Minimum memory in MB' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minMemoryMB?: number;

  @ApiPropertyOptional({ example: 200, description: 'Maximum memory in MB' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxMemoryMB?: number;

  @ApiPropertyOptional({
    enum: ['memory', 'cpu', 'name', 'state'],
    default: 'name',
  })
  @IsOptional()
  @IsIn(['memory', 'cpu', 'name', 'state'])
  sortBy: 'memory' | 'cpu' | 'name' | 'state' = 'name';

  @ApiPropertyOptional({
    enum: ['asc', 'desc'],
    default: 'asc',
  })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'asc';
}
