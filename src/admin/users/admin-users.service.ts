import { Injectable,
     NotFoundException,
     ForbiddenException,
    } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AdminUsersQueryDto } from './dto/admin-users-query.dto';

@Injectable()
export class AdminUsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: AdminUsersQueryDto) {
    const {
      page = 1,
      limit = 20,
      search,
      role,
      status,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const where = {
      ...(search
        ? {
            OR: [
              { name: { contains: search.trim(), mode: 'insensitive' as const } },
              { email: { contains: search.trim(), mode: 'insensitive' as const } },
            ],
          }
        : {}),
      ...(role ? { role } : {}),
      ...(status ? { isActive: status === 'active' } : {}),
    };

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          totalXp: true,
          createdAt: true,
          _count: {
            select: {
              challengeProgress: {
                where: { status: 'COMPLETED' },
              },
              challengeAttempts: true,
              sessions: {
                where: {
                  revokedAt: null,
                  expiresAt: { gt: new Date() },
                },
              },
            },
          },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      data: users.map((user) => ({
        ...user,
        level: Math.floor(user.totalXp / 500) + 1,
        stats: {
          challengesSolved: user._count.challengeProgress,
          totalAttempts: user._count.challengeAttempts,
          activeSessions: user._count.sessions,
        },
        _count: undefined,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        emailVerified: true,
        totalXp: true,
        createdAt: true,
        updatedAt: true,
        challengeProgress: {
          orderBy: { updatedAt: 'desc' },
          include: {
            challenge: {
              select: {
                id: true,
                title: true,
                slug: true,
                difficulty: true,
                xpReward: true,
                category: {
                  select: { name: true },
                },
              },
            },
          },
        },
        challengeAttempts: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            score: true,
            isCompleted: true,
            evaluationStatus: true,
            startedAt: true,
            completedAt: true,
            challenge: {
              select: {
                id: true,
                title: true,
                difficulty: true,
              },
            },
          },
        },
        sessions: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            userAgent: true,
            ipAddress: true,
            createdAt: true,
            expiresAt: true,
            revokedAt: true,
          },
        },
        _count: {
          select: {
            challengeProgress: {
              where: { status: 'COMPLETED' },
            },
            challengeAttempts: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      ...user,
      level: Math.floor(user.totalXp / 500) + 1,
      stats: {
        challengesSolved: user._count.challengeProgress,
        totalAttempts: user._count.challengeAttempts,
      },
      _count: undefined,
    };
  }
  
  async updateUserStatus(
    targetUserId: string,
    actorUserId: string,
    isActive: boolean,
    ipAddress?: string,
    userAgent?: string,
  ) {
    if (targetUserId === actorUserId && !isActive) {
      throw new ForbiddenException(
        'You cannot suspend your own account',
      );
    }
  
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: targetUserId },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
        },
      });
  
      if (!user) {
        throw new NotFoundException('User not found');
      }
  
      if (user.isActive === isActive) {
        return {
          message: 'Account status is already up to date',
          user,
          revokedSessionCount: 0,
        };
      }
  
      const now = new Date();
      let revokedSessionCount = 0;
  
      if (!isActive) {
        const revoked = await tx.session.updateMany({
          where: {
            userId: targetUserId,
            revokedAt: null,
          },
          data: {
            revokedAt: now,
          },
        });
  
        revokedSessionCount = revoked.count;
      }
  
      const updatedUser = await tx.user.update({
        where: { id: targetUserId },
        data: { isActive },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      });
  
      await tx.adminAuditLog.create({
        data: {
          actorUserId,
          targetUserId,
          action: isActive
            ? 'USER_REACTIVATED'
            : 'USER_SUSPENDED',
          details: {
            previousStatus: user.isActive,
            newStatus: isActive,
            revokedSessionCount,
          },
          ipAddress,
          userAgent,
        },
      });
  
      return {
        message: isActive
          ? 'User account reactivated successfully'
          : 'User account suspended successfully',
        user: updatedUser,
        revokedSessionCount,
      };
    });
  }
}