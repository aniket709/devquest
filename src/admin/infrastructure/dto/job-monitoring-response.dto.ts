
import { ApiProperty } from '@nestjs/swagger';

export class JobUserDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  email: string;
}

export class JobMetricDto {
  @ApiProperty()
  jobId: string;

  @ApiProperty()
  jobName: string;

  @ApiProperty()
  queueName: string;

  @ApiProperty()
  workerName: string;

  @ApiProperty()
  status: string;

  @ApiProperty({ type: JobUserDto, nullable: true })
  user: JobUserDto | null;

  @ApiProperty({ nullable: true })
  attemptId: string | null;

  @ApiProperty({ nullable: true })
  challengeId: string | null;

  @ApiProperty({ nullable: true })
  executionId: string | null;

  @ApiProperty()
  attemptsMade: number;

  @ApiProperty()
  maxAttempts: number;

  @ApiProperty({ nullable: true })
  createdAt: string | null;

  @ApiProperty({ nullable: true })
  processedOn: string | null;

  @ApiProperty({ nullable: true })
  finishedOn: string | null;
}

export class JobPaginationDto {
  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}

export class JobMonitoringResponseDto {
  @ApiProperty()
  checkedAt: string;

  @ApiProperty({ type: [JobMetricDto] })
  jobs: JobMetricDto[];

  @ApiProperty({ type: JobPaginationDto })
  pagination: JobPaginationDto;
}
