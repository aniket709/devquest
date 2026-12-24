
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DashboardResponseDto } from './dto/dashboard-response.dto';

@Injectable()
export class ProgressService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(userId: string): Promise<DashboardResponseDto> {
    const [
      user,
      completedProgress,
      passedAttempts,
      failedAttempts,
      categories,
    ] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { totalXp: true },
      }),

      this.prisma.challengeProgress.findMany({
        where: {
          userId,
          status: 'COMPLETED',
          challenge: { isPublished: true },
        },
        select: {
          completedAt: true,
          challenge: {
            select: {
              id: true,
              title: true,
              slug: true,
              difficulty: true,
              xpReward: true,
            },
          },
        },
        orderBy: { completedAt: 'desc' },
      }),

      this.prisma.challengeAttempt.count({
        where: {
          userId,
          evaluationStatus: 'PASSED',
        },
      }),

      this.prisma.challengeAttempt.count({
        where: {
          userId,
          evaluationStatus: 'FAILED',
        },
      }),

      this.prisma.challengeCategory.findMany({
        where: {
          isPublished: true,
        },
        orderBy: {
          sortOrder: 'asc',
        },
        select: {
          id: true,
          name: true,
          slug: true,
          challenges: {
            where: {
              isPublished: true,
            },
            select: {
              id: true,
              progressRecords: {
                where: {
                  userId,
                  status: 'COMPLETED',
                },
                select: {
                  id: true,
                },
              },
            },
          },
        },
      }),
    ]);


    // Difficulty statistics
    const difficultyStats = {
      beginner: 0,
      intermediate: 0,
      advanced: 0,
    };

    for (const progress of completedProgress) {
      switch (progress.challenge.difficulty) {
        case 'BEGINNER':
          difficultyStats.beginner++;
          break;
        case 'INTERMEDIATE':
          difficultyStats.intermediate++;
          break;
        case 'ADVANCED':
          difficultyStats.advanced++;
          break;
      }
    }

    // Player level: 500 XP per level
    const level = Math.floor(user.totalXp / 500) + 1;
    const currentLevelXp = user.totalXp % 500;

    const player = {
      totalXp: user.totalXp,
      level,
      currentLevelXp,
      nextLevelXp: 500,
      xpToNextLevel: 500 - currentLevelXp,
    };

    // Leaderboard rank
const usersAhead = await this.prisma.user.count({
    where: {
      totalXp: {
        gt: user.totalXp,
      },
    },
  });
  
  const leaderboardRank = usersAhead + 1;

    // Success rate
    const totalEvaluated = passedAttempts + failedAttempts;

    const successRate =
      totalEvaluated === 0
        ? 0
        : Math.round((passedAttempts / totalEvaluated) * 100);

    // Active streak (UTC calendar days)
    const completedDays = new Set(
      completedProgress
        .filter((progress) => progress.completedAt !== null)
        .map((progress) =>
          Math.floor(progress.completedAt!.getTime() / 86400000),
        ),
    );

    const today = Math.floor(Date.now() / 86400000);

    let streakDay = completedDays.has(today)
      ? today
      : today - 1;

    let activeStreak = 0;

    while (completedDays.has(streakDay)) {
      activeStreak++;
      streakDay--;
    }

    const modules = categories.map((category) => {
        const totalChallenges = category.challenges.length;
      
        const completedChallenges = category.challenges.filter(
          (challenge) => challenge.progressRecords.length > 0,
        ).length;
      
        const remainingChallenges = totalChallenges - completedChallenges;
      
        const completionPercentage =
          totalChallenges === 0
            ? 0
            : Math.round((completedChallenges / totalChallenges) * 100);
      
        return {
          id: category.id,
          name: category.name,
          slug: category.slug,
          totalChallenges,
          completedChallenges,
          remainingChallenges,
          completionPercentage,
        };
      });

    return {
      player,

      stats: {
        totalXp: user.totalXp,
        totalSolved: completedProgress.length,
        successRate,
        activeStreak,
        leaderboardRank,
      },

      difficultyStats,

      solvedChallenges: completedProgress.map((progress) => ({
        ...progress.challenge,
        completedAt: progress.completedAt!,
      })),
      modules,
    };
  }
}
