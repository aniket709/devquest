
import { ApiProperty } from '@nestjs/swagger';

export class DockerContainerMetricDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  state: string;

  @ApiProperty()
  status: string;

  @ApiProperty({ nullable: true })
  attemptId: string | null;

  @ApiProperty({ nullable: true })
  userId: string | null;

  @ApiProperty({ nullable: true })
  userName: string | null;

  @ApiProperty({ nullable: true })
  userEmail: string | null;

  @ApiProperty({ nullable: true, example: 104857600 })
  memoryUsageBytes: number | null;

  @ApiProperty({ nullable: true, example: 268435456 })
  memoryLimitBytes: number | null;

  @ApiProperty({ nullable: true, example: 39.06 })
  memoryPercent: number | null;

  @ApiProperty({ nullable: true, example: 12.5 })
  cpuPercent: number | null;
}

export class DockerUserResourceDto {
  @ApiProperty()
  userId: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ example: 2 })
  activeContainers: number;

  @ApiProperty({ example: 104857600 })
  memoryUsageBytes: number;

  @ApiProperty({ nullable: true, example: 12.5 })
  cpuPercent: number | null;
}
export class DockerPaginationDto {
    @ApiProperty()
    total: number;
  
    @ApiProperty()
    page: number;
  
    @ApiProperty()
    limit: number;
  
    @ApiProperty()
    totalPages: number;
  }

export class DockerMonitoringResponseDto {
  @ApiProperty()
  
  checkedAt: string;

  @ApiProperty()
  totalContainers: number;

  @ApiProperty()
  runningContainers: number;

  @ApiProperty()
  stoppedContainers: number;

  @ApiProperty()
  totalMemoryUsageBytes: number;

  @ApiProperty({ type: [DockerContainerMetricDto] })
  containers: DockerContainerMetricDto[];

  @ApiProperty({ type: [DockerUserResourceDto] })
  users: DockerUserResourceDto[];

@ApiProperty({ type: DockerPaginationDto })
pagination: DockerPaginationDto;
}


  
