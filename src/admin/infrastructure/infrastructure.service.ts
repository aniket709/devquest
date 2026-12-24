
import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { InfrastructureHealthResponseDto } from './dto/infrastructure-health-response.dto';
import { DockerSandboxAdapter } from '../../execution/sandbox/docker-sandbox.adapter';
import { DockerMonitoringResponseDto, DockerUserResourceDto } from './dto/docker-monitoring-response.dto';
import { DockerMonitoringQueryDto } from './dto/docker-monitoring-query.dto';
import { QueueMonitoringResponseDto } from './dto/queue-monitoring-response.dto';
import { QueueMonitoringQueryDto } from './dto/queue-monitoring-query.dto';
import { ServiceUnavailableException } from '@nestjs/common';
import { RedisLockService } from '../../redis/redis-lock.service';
import { WorkerMonitoringQueryDto } from './dto/worker-monitoring-query.dto';
import { WorkerMonitoringResponseDto } from './dto/worker-monitoring-response.dto';
import { Job } from 'bullmq';
import { JobMonitoringQueryDto } from './dto/job-monitoring-query.dto';
import { JobMonitoringResponseDto } from './dto/job-monitoring-response.dto';

@Injectable()
export class InfrastructureService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly dockerSandbox: DockerSandboxAdapter,
        private readonly redisLock: RedisLockService,

        @InjectQueue('challenge-execution')
        private readonly executionQueue: Queue,
        @InjectQueue('challenge-evaluation')
        private readonly evaluationQueue: Queue,
    ) { }

    async getHealth(): Promise<InfrastructureHealthResponseDto> {
        const [database, redis] = await Promise.all([
            this.checkDatabase(),
            this.checkRedis(),
        ]);

        const api = {
            status: 'up' as const,
            uptimeSeconds: Math.floor(process.uptime()),
        };

        const services = {
            api,
            database,
            redis,
        };

        const overallHealthy = Object.values(services).every(
            (service) => service.status === 'up',
        );

        return {
            status: overallHealthy ? 'healthy' : 'degraded',
            checkedAt: new Date().toISOString(),
            services,
        };
    }

    private async checkDatabase() {
        try {
            await this.prisma.$queryRaw`SELECT 1`;

            return {
                status: 'up' as const,
                message: 'PostgreSQL connection successful',
            };
        } catch {
            return {
                status: 'down' as const,
                message: 'PostgreSQL connection failed',
            };
        }
    }

    private async checkRedis() {
        try {
            await this.executionQueue.getJobCounts();

            return {
                status: 'up' as const,
                message: 'Redis connection through BullMQ successful',
            };
        } catch {
            return {
                status: 'down' as const,
                message: 'Redis connection failed',
            };
        }
    }

    async getDockerMetrics(
        query: DockerMonitoringQueryDto,
    ): Promise<DockerMonitoringResponseDto> {
        const dockerContainers =
            await this.dockerSandbox.getManagedContainerMetrics();

        // 1. Find attempts associated with Docker containers.
        const attemptIds = Array.from(
            new Set(
                dockerContainers
                    .map((container) => container.attemptId)
                    .filter((id): id is string => id !== null),
            ),
        );

        // 2. Fetch attempt owners.
        const attempts = attemptIds.length
            ? await this.prisma.challengeAttempt.findMany({
                where: {
                    id: { in: attemptIds },
                },
                select: {
                    id: true,
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        },
                    },
                },
            })
            : [];

        const attemptUserMap = new Map(
            attempts.map((attempt) => [attempt.id, attempt.user]),
        );

        // 3. Attach user information to containers.
        const containers = dockerContainers.map((container) => {
            const user = container.attemptId
                ? attemptUserMap.get(container.attemptId)
                : undefined;

            return {
                ...container,
                userId: user?.id ?? null,
                userName: user?.name ?? null,
                userEmail: user?.email ?? null,
            };
        });

        // 4. Calculate global Docker statistics.
        const runningContainers = containers.filter(
            (container) => container.state === 'running',
        );

        const totalMemoryUsageBytes = runningContainers.reduce(
            (total, container) =>
                total + (container.memoryUsageBytes ?? 0),
            0,
        );

        // 5. Aggregate current resources per user.
        const userResources = new Map<string, DockerUserResourceDto>();

        for (const container of runningContainers) {
            if (!container.userId) continue;

            let user = userResources.get(container.userId);

            if (!user) {
                user = {
                    userId: container.userId,
                    name: container.userName!,
                    email: container.userEmail!,
                    activeContainers: 0,
                    memoryUsageBytes: 0,
                    cpuPercent: null,
                };

                userResources.set(container.userId, user);
            }

            user.activeContainers++;
            user.memoryUsageBytes += container.memoryUsageBytes ?? 0;

            if (container.cpuPercent !== null) {
                user.cpuPercent =
                    (user.cpuPercent ?? 0) + container.cpuPercent;
            }
        }

        // 6. Apply filters.
        let filtered = [...containers];

        if (query.state === 'running') {
            filtered = filtered.filter(
                (container) => container.state === 'running',
            );
        } else if (query.state === 'stopped') {
            filtered = filtered.filter(
                (container) => container.state !== 'running',
            );
        }

        if (query.search?.trim()) {
            const search = query.search.trim().toLowerCase();

            filtered = filtered.filter((container) =>
                [
                    container.id,
                    container.name,
                    container.attemptId,
                    container.userName,
                    container.userEmail,
                ].some((value) =>
                    value?.toLowerCase().includes(search),
                ),
            );
        }

        const MB = 1024 * 1024;

        if (query.minMemoryMB !== undefined) {
            filtered = filtered.filter(
                (container) =>
                    container.memoryUsageBytes !== null &&
                    container.memoryUsageBytes >= query.minMemoryMB! * MB,
            );
        }

        if (query.maxMemoryMB !== undefined) {
            filtered = filtered.filter(
                (container) =>
                    container.memoryUsageBytes !== null &&
                    container.memoryUsageBytes <= query.maxMemoryMB! * MB,
            );
        }

        // 7. Sort results.
        const direction = query.sortOrder === 'desc' ? -1 : 1;

        filtered.sort((a, b) => {
            let comparison = 0;

            switch (query.sortBy) {
                case 'memory':
                    comparison =
                        (a.memoryUsageBytes ?? -1) -
                        (b.memoryUsageBytes ?? -1);
                    break;

                case 'cpu':
                    comparison =
                        (a.cpuPercent ?? -1) -
                        (b.cpuPercent ?? -1);
                    break;

                case 'name':
                    comparison = a.name.localeCompare(b.name);
                    break;

                case 'state':
                    comparison = a.state.localeCompare(b.state);
                    break;
            }

            return comparison * direction;
        });

        // 8. Pagination.
        const total = filtered.length;
        const page = query.page ?? 1;
        const limit = query.limit ?? 10;
        const totalPages = Math.ceil(total / limit);

        const paginatedContainers = filtered.slice(
            (page - 1) * limit,
            page * limit,
        );

        // 9. Return response.
        return {
            checkedAt: new Date().toISOString(),
            totalContainers: containers.length,
            runningContainers: runningContainers.length,
            stoppedContainers: containers.length - runningContainers.length,
            totalMemoryUsageBytes,
            containers: paginatedContainers,
            users: Array.from(userResources.values())
                .filter((user) => {
                    if (!query.search?.trim()) {
                        return true;
                    }

                    const search = query.search.trim().toLowerCase();

                    return (
                        user.name.toLowerCase().includes(search) ||
                        user.email.toLowerCase().includes(search) ||
                        user.userId.toLowerCase().includes(search)
                    );
                })
                .sort((a, b) => b.memoryUsageBytes - a.memoryUsageBytes),
            pagination: {
                total,
                page,
                limit,
                totalPages,
            },
        };
    }
    async getQueueMetrics(
        query: QueueMonitoringQueryDto,
    ): Promise<QueueMonitoringResponseDto> {
        const queueDefinitions = [
            {
                name: 'challenge-execution',
                queue: this.executionQueue,
            },
            {
                name: 'challenge-evaluation',
                queue: this.evaluationQueue,
            },
        ];

        const queues = await Promise.all(
            queueDefinitions.map(async ({ name, queue }) => {
                const counts = await queue.getJobCounts(
                    'waiting',
                    'active',
                    'completed',
                    'failed',
                    'delayed',
                );

                const waiting = counts.waiting ?? 0;
                const active = counts.active ?? 0;
                const completed = counts.completed ?? 0;
                const failed = counts.failed ?? 0;
                const delayed = counts.delayed ?? 0;

                return {
                    name,
                    jobs: {
                        waiting,
                        active,
                        completed,
                        failed,
                        delayed,
                        total: waiting + active + completed + failed + delayed,
                    },
                };
            }),
        );

        // Search
        let filtered = [...queues];

        if (query.search?.trim()) {
            const search = query.search.trim().toLowerCase();

            filtered = filtered.filter((queue) =>
                queue.name.toLowerCase().includes(search),
            );
        }

        // Sort
        const direction = query.sortOrder === 'desc' ? -1 : 1;

        filtered.sort((a, b) => {
            if (query.sortBy === 'name') {
                return a.name.localeCompare(b.name) * direction;
            }

            const key = query.sortBy;

            return (a.jobs[key] - b.jobs[key]) * direction;
        });

        // Pagination
        const total = filtered.length;
        const page = query.page ?? 1;
        const limit = query.limit ?? 10;
        const totalPages = Math.ceil(total / limit);

        const paginatedQueues = filtered.slice(
            (page - 1) * limit,
            page * limit,
        );

        return {
            checkedAt: new Date().toISOString(),
            queues: paginatedQueues,
            pagination: {
                total,
                page,
                limit,
                totalPages,
            },
        };
    }
    async getWorkerMetrics(
        query: WorkerMonitoringQueryDto,
    ): Promise<WorkerMonitoringResponseDto> {
        const redis = this.redisLock.getClient();

        const workerDefinitions = [
            {
                name: 'execution',
                queue: this.executionQueue,
                concurrency: 10,
            },
            {
                name: 'evaluation',
                queue: this.evaluationQueue,
                concurrency: 5,
            },
        ];

        let workers;

        try {
            workers = await Promise.all(
                workerDefinitions.map(async ({ name, queue, concurrency }) => {
                    const heartbeatKey = `devquest:workers:${name}:heartbeat`;
                    const activityKey = `devquest:workers:${name}:activity`;

                    const [heartbeatRaw, activity, counts] = await Promise.all([
                        redis.get(heartbeatKey),
                        redis.hgetall(activityKey),
                        queue.getJobCounts('active', 'completed', 'failed'),
                    ]);

                    let heartbeat: {
                        pid: number;
                        lastHeartbeatAt: string;
                    } | null = null;

                    if (heartbeatRaw) {
                        try {
                            heartbeat = JSON.parse(heartbeatRaw);
                        } catch {
                            throw new Error(`Invalid heartbeat data for ${name}`);
                        }
                    }

                    const lastHeartbeatAt = heartbeat?.lastHeartbeatAt ?? null;

                    const heartbeatAgeSeconds = lastHeartbeatAt
                        ? Math.max(
                            0,
                            Math.floor(
                                (Date.now() - new Date(lastHeartbeatAt).getTime()) / 1000,
                            ),
                        )
                        : null;

                    if (
                        lastHeartbeatAt &&
                        Number.isNaN(new Date(lastHeartbeatAt).getTime())
                    ) {
                        throw new Error(`Invalid heartbeat timestamp for ${name}`);
                    }

                    return {
                        name,
                        status:
                            heartbeatAgeSeconds !== null &&
                                heartbeatAgeSeconds <= 30
                                ? ('online' as const)
                                : ('offline' as const),
                        pid: heartbeat?.pid ?? null,
                        lastHeartbeatAt,
                        heartbeatAgeSeconds,
                        lastSuccessfulJobAt:
                            activity.lastSuccessfulJobAt || null,
                        lastFailedJobAt:
                            activity.lastFailedJobAt || null,
                        concurrency,
                        active: counts.active ?? 0,
                        completed: counts.completed ?? 0,
                        failed: counts.failed ?? 0,
                        totalCompleted: Number(activity.completed ?? 0),
                        totalFailed: Number(activity.failed ?? 0),
                    };
                }),
            );
        } catch (error) {
            throw new ServiceUnavailableException(
                'Worker monitoring is currently unavailable. Redis or BullMQ could not be reached.',
            );
        }

        let filtered = [...workers];

        if (query.search?.trim()) {
            const search = query.search.trim().toLowerCase();

            filtered = filtered.filter((worker) =>
                worker.name.toLowerCase().includes(search),
            );
        }

        if (query.status) {
            filtered = filtered.filter(
                (worker) => worker.status === query.status,
            );
        }

        const direction = query.sortOrder === 'desc' ? -1 : 1;

        filtered.sort((a, b) => {
            if (query.sortBy === 'name') {
                return a.name.localeCompare(b.name) * direction;
            }

            if (query.sortBy === 'status') {
                return a.status.localeCompare(b.status) * direction;
            }

            if (query.sortBy === 'lastHeartbeatAt') {
                return (
                    (a.lastHeartbeatAt
                        ? new Date(a.lastHeartbeatAt).getTime()
                        : 0) -
                    (b.lastHeartbeatAt
                        ? new Date(b.lastHeartbeatAt).getTime()
                        : 0)
                ) * direction;
            }

            return (a[query.sortBy] - b[query.sortBy]) * direction;
        });

        const total = filtered.length;
        const page = query.page ?? 1;
        const limit = query.limit ?? 10;

        return {
            checkedAt: new Date().toISOString(),
            monitoringStatus: 'available',
            workers: filtered.slice((page - 1) * limit, page * limit),
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        };
    }

    async getJobMetrics(
        query: JobMonitoringQueryDto,
      ): Promise<JobMonitoringResponseDto> {
        const queueDefinitions = [
          {
            queueName: 'challenge-execution',
            workerName: 'execution',
            queue: this.executionQueue,
          },
          {
            queueName: 'challenge-evaluation',
            workerName: 'evaluation',
            queue: this.evaluationQueue,
          },
        ];
      
        const statuses = [
          'waiting',
          'active',
          'completed',
          'failed',
          'delayed',
        ] as const;
      
        const collectedJobs: Array<{
          job: Job;
          queueName: string;
          workerName: string;
          status: (typeof statuses)[number];
        }> = [];
      
        // Retrieve retained jobs from both queues.
        for (const definition of queueDefinitions) {
          for (const status of statuses) {
            const jobs = await definition.queue.getJobs(
              [status],
              0,
              -1,
              true,
            );
      
            for (const job of jobs) {
              collectedJobs.push({
                job,
                queueName: definition.queueName,
                workerName: definition.workerName,
                status,
              });
            }
          }
        }
      
        // Collect unique attempt IDs.
        const attemptIds = Array.from(
            new Set(
              collectedJobs
                .map(({ job }) => {
                  const data = job.data as { attemptId?: unknown };
                  return typeof data.attemptId === 'string'
                    ? data.attemptId
                    : null;
                })
                .filter((id): id is string => id !== null),
            ),
          );
      
        // Resolve attempt ownership through PostgreSQL.
        const attempts = attemptIds.length
          ? await this.prisma.challengeAttempt.findMany({
              where: {
                id: { in: attemptIds },
              },
              select: {
                id: true,
                userId: true,
                challengeId: true,
                user: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
              },
            })
          : [];
      
        const attemptMap = new Map(
          attempts.map((attempt) => [attempt.id, attempt]),
        );
      
        // Build monitoring records.
        let jobs = collectedJobs.map(
          ({ job, queueName, workerName, status }) => {
            const data = job.data as {
              attemptId?: string;
              executionId?: string;
            };
      
            const attempt = data.attemptId
              ? attemptMap.get(data.attemptId)
              : undefined;
      
            return {
              jobId: String(job.id ?? ''),
              jobName: job.name,
              queueName,
              workerName,
              status,
              user: attempt
                ? {
                    id: attempt.user.id,
                    name: attempt.user.name,
                    email: attempt.user.email,
                  }
                : null,
              attemptId: attempt?.id ?? data.attemptId ?? null,
              challengeId: attempt?.challengeId ?? null,
              executionId: data.executionId ?? null,
              attemptsMade: job.attemptsMade,
              maxAttempts: job.opts.attempts ?? 1,
              createdAt:
                job.timestamp != null
                  ? new Date(job.timestamp).toISOString()
                  : null,
              processedOn:
                job.processedOn != null
                  ? new Date(job.processedOn).toISOString()
                  : null,
              finishedOn:
                job.finishedOn != null
                  ? new Date(job.finishedOn).toISOString()
                  : null,
            };
          },
        );
      
        // Queue filter.
        if (query.queueName) {
          jobs = jobs.filter(
            (job) => job.queueName === query.queueName,
          );
        }
      
        // Status filter.
        if (query.status) {
          jobs = jobs.filter(
            (job) => job.status === query.status,
          );
        }
      
        // User filter: ID, name or email.
        if (query.user?.trim()) {
          const userSearch = query.user.trim().toLowerCase();
      
          jobs = jobs.filter(
            (job) =>
              job.user?.id.toLowerCase().includes(userSearch) ||
              job.user?.name.toLowerCase().includes(userSearch) ||
              job.user?.email.toLowerCase().includes(userSearch),
          );
        }
      
        // General search.
        if (query.search?.trim()) {
          const search = query.search.trim().toLowerCase();
      
          jobs = jobs.filter((job) =>
            [
              job.jobId,
              job.jobName,
              job.queueName,
              job.workerName,
              job.user?.id,
              job.user?.name,
              job.user?.email,
              job.attemptId,
              job.challengeId,
              job.executionId,
            ]
              .filter(Boolean)
              .some((value) =>
                String(value).toLowerCase().includes(search),
              ),
          );
        }
      
        // Sorting.
        const direction = query.sortOrder === 'asc' ? 1 : -1;
      
        jobs.sort((a, b) => {
          if (query.sortBy === 'createdAt') {
            return (
              ((a.createdAt ? new Date(a.createdAt).getTime() : 0) -
                (b.createdAt ? new Date(b.createdAt).getTime() : 0)) *
              direction
            );
          }
      
          const valueA =
            query.sortBy === 'userEmail'
              ? a.user?.email ?? ''
              : a[query.sortBy];
      
          const valueB =
            query.sortBy === 'userEmail'
              ? b.user?.email ?? ''
              : b[query.sortBy];
      
          return String(valueA).localeCompare(String(valueB)) * direction;
        });
      
        // Pagination.
        const total = jobs.length;
        const page = query.page ?? 1;
        const limit = query.limit ?? 10;
      
        const totalPages = Math.ceil(total / limit);
      
        const paginatedJobs = jobs.slice(
          (page - 1) * limit,
          page * limit,
        );
      
        return {
          checkedAt: new Date().toISOString(),
          jobs: paginatedJobs,
          pagination: {
            total,
            page,
            limit,
            totalPages,
          },
        };
      }



}
