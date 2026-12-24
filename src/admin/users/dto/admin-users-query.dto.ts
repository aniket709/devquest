import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MaxLength,
} from 'class-validator';

export class AdminUsersQueryDto {
    @ApiPropertyOptional({
     description: 'Page number',
     default: 1,
     minimum: 1,
      })
      @IsOptional()
      @Type(() => Number)
      @IsInt()
      @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    description: 'limit ',
    default: 1,
    minimum: 1,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit: number = 20;


  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['USER', 'ADMIN'])
  role?: 'USER' | 'ADMIN';

   @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['active', 'suspended'])
  status?: 'active' | 'suspended';

@ApiPropertyOptional()
  @IsOptional()
  @IsIn(['createdAt', 'totalXp', 'name'])
  sortBy: 'createdAt' | 'totalXp' | 'name' = 'createdAt';
  
@ApiPropertyOptional()
  @IsOptional()
  @IsIn(['asc', 'desc'])
  sortOrder: 'asc' | 'desc' = 'desc';
}