import { ApiProperty } from '@nestjs/swagger';

export class WorkerMetricDto {
  @ApiProperty({ example: 'execution' })
  name: string;

  @ApiProperty({ enum: ['online', 'offline'], example: 'online' })
  status: 'online' | 'offline';

  @ApiProperty({ example: 82906, nullable: true })
  pid: number | null;

  @ApiProperty({
    example: '2026-12-24T11:41:31.454Z',
    nullable: true,
  })
  lastHeartbeatAt: string | null;

  @ApiProperty({ example: 5, nullable: true })
  heartbeatAgeSeconds: number | null;

  @ApiProperty({
    example: '2026-12-24T11:40:00.000Z',
    nullable: true,
  })
  lastSuccessfulJobAt: string | null;

  @ApiProperty({
    example: '2026-12-24T10:30:00.000Z',
    nullable: true,
  })
  lastFailedJobAt: string | null;

  @ApiProperty({ example: 10 })
  concurrency: number;

  @ApiProperty({ example: 2 })
  active: number;

  @ApiProperty({ example: 100 })
  completed: number;

  @ApiProperty({ example: 3 })
  failed: number;

  @ApiProperty({ example: 1250 })
  totalCompleted: number;

  @ApiProperty({ example: 12 })
  totalFailed: number;
}

export class WorkerPaginationDto {
  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}

export class WorkerMonitoringResponseDto {
  @ApiProperty({ example: '2026-12-24T11:45:00.000Z' })
  checkedAt: string;

  @ApiProperty({ example: 'available', enum: ['available'] })
  monitoringStatus: 'available';

  @ApiProperty({ type: [WorkerMetricDto] })
  workers: WorkerMetricDto[];

  @ApiProperty({ type: WorkerPaginationDto })
  pagination: WorkerPaginationDto;
}