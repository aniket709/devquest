import { ApiProperty } from '@nestjs/swagger';

export class QueueJobCountsDto {
  @ApiProperty({ example: 5 })
  waiting: number;

  @ApiProperty({ example: 2 })
  active: number;

  @ApiProperty({ example: 100 })
  completed: number;

  @ApiProperty({ example: 3 })
  failed: number;

  @ApiProperty({ example: 1 })
  delayed: number;

  @ApiProperty({ example: 111 })
  total: number;
}

export class QueuePaginationDto {
    @ApiProperty()
    total: number;
  
    @ApiProperty()
    page: number;
  
    @ApiProperty()
    limit: number;
  
    @ApiProperty()
    totalPages: number;
  }

export class QueueMetricDto {
  @ApiProperty({ example: 'challenge-execution' })
  name: string;

  @ApiProperty({ type: QueueJobCountsDto })
  jobs: QueueJobCountsDto;
}

export class QueueMonitoringResponseDto {
  @ApiProperty()
  checkedAt: string;

  @ApiProperty({ type: [QueueMetricDto] })
  queues: QueueMetricDto[];

  @ApiProperty({ type: QueuePaginationDto })
pagination: QueuePaginationDto;
}