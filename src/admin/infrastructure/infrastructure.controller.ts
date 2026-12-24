
import {
    Controller,
    Get,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOkResponse,
    ApiTags,
} from '@nestjs/swagger';
import { AdminGuard } from '../../auth/guards/admin.guard';
import { InfrastructureService } from './infrastructure.service';
import { InfrastructureHealthResponseDto } from './dto/infrastructure-health-response.dto';
import { DockerMonitoringResponseDto } from './dto/docker-monitoring-response.dto';
import { Query } from '@nestjs/common';
import { DockerMonitoringQueryDto } from './dto/docker-monitoring-query.dto';
import { QueueMonitoringResponseDto } from './dto/queue-monitoring-response.dto';
import { QueueMonitoringQueryDto } from './dto/queue-monitoring-query.dto';
import { WorkerMonitoringQueryDto } from './dto/worker-monitoring-query.dto';
import { WorkerMonitoringResponseDto } from './dto/worker-monitoring-response.dto';
import { JobMonitoringQueryDto } from './dto/job-monitoring-query.dto';
import { JobMonitoringResponseDto } from './dto/job-monitoring-response.dto';

@ApiTags('Admin - Infrastructure')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('admin/infrastructure')
export class InfrastructureController {
    constructor(
        private readonly infrastructureService: InfrastructureService,
    ) { }

    @Get('health')
    @ApiOkResponse({
        description: 'Infrastructure health status',
        type: InfrastructureHealthResponseDto,
    })
    getHealth(): Promise<InfrastructureHealthResponseDto> {
        return this.infrastructureService.getHealth();
    }
    @Get('docker')
    @ApiOkResponse({
        description: 'Docker sandbox resource metrics',
        type: DockerMonitoringResponseDto,
    })
    getDockerMetrics(
        @Query() query: DockerMonitoringQueryDto,
    ): Promise<DockerMonitoringResponseDto> {
        return this.infrastructureService.getDockerMetrics(query);
    }

    @Get('queues')
    @ApiOkResponse({
        description: 'BullMQ execution and evaluation queue metrics',
        type: QueueMonitoringResponseDto,
    })
    getQueueMetrics(
        @Query() query: QueueMonitoringQueryDto,
    ): Promise<QueueMonitoringResponseDto> {
        return this.infrastructureService.getQueueMetrics(query);
    }

    @Get('workers')
    @ApiOkResponse({
        description: 'Execution and evaluation worker health metrics',
        type: WorkerMonitoringResponseDto,
    })
    getWorkerMetrics(
        @Query() query: WorkerMonitoringQueryDto,
    ): Promise<WorkerMonitoringResponseDto> {
        return this.infrastructureService.getWorkerMetrics(query);
    }

    @Get('jobs')
    @ApiOkResponse({
        description: 'Retained BullMQ jobs with related user and challenge details',
        type: JobMonitoringResponseDto,
    })
    getJobMetrics(
        @Query() query: JobMonitoringQueryDto,
    ): Promise<JobMonitoringResponseDto> {
        return this.infrastructureService.getJobMetrics(query);
    }

}
