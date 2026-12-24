
import { ApiProperty } from '@nestjs/swagger';

export class InfrastructureServiceHealthDto {
  @ApiProperty({ example: 'up', enum: ['up', 'down'] })
  status: 'up' | 'down';

  @ApiProperty({
    example: 'PostgreSQL connection successful',
  })
  message: string;
}

export class ApiHealthDto {
  @ApiProperty({ example: 'up' })
  status: 'up';

  @ApiProperty({ example: 1250 })
  uptimeSeconds: number;
}

export class InfrastructureServicesDto {
  @ApiProperty({ type: ApiHealthDto })
  api: ApiHealthDto;

  @ApiProperty({ type: InfrastructureServiceHealthDto })
  database: InfrastructureServiceHealthDto;

  @ApiProperty({ type: InfrastructureServiceHealthDto })
  redis: InfrastructureServiceHealthDto;
}

export class InfrastructureHealthResponseDto {
  @ApiProperty({ example: 'healthy', enum: ['healthy', 'degraded'] })
  status: 'healthy' | 'degraded';

  @ApiProperty({ example: '2026-12-24T10:30:00.000Z' })
  checkedAt: string;

  @ApiProperty({ type: InfrastructureServicesDto })
  services: InfrastructureServicesDto;
}
