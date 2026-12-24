import { ConflictException, Injectable, InternalServerErrorException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { GetChallengesQueryDto } from './dto/category.dto';
import { ChallengeDetailResponseDto } from './dto/challenge-detail-response.dto';
import { StartChallengeResponseDto } from './dto/start-challenge-response.dto';
import { Prisma } from 'src/generated/prisma/client';

@Injectable()
export class ChallengesService {

    constructor(private readonly  prisma: PrismaService ){}
    
    async findAll(query: GetChallengesQueryDto) {
      const { page, limit, difficulty, search } = query;
      const skip = (page - 1) * limit;
    
      const where: Prisma.ChallengeWhereInput = {
        isPublished: true,
        category: {
          isPublished: true,
        },
        ...(difficulty && { difficulty }),
        ...(search?.trim() && {
          title: {
            contains: search.trim(),
            mode: 'insensitive',
          },
        }),
      };
    
      const [data, total] = await this.prisma.$transaction([
        this.prisma.challenge.findMany({
          where,
          skip,
          take: limit,
          select: {
            id: true,
            title: true,
            slug: true,
            description: true,
            difficulty: true,
            xpReward: true,
            category: {
              select: {
                id: true,
                name: true,
                slug: true,
              },
            },
          },
          orderBy: [
            { category: { sortOrder: 'asc' } },
            { sortOrder: 'asc' },
            { createdAt: 'desc' },
          ],
        }),
        this.prisma.challenge.count({ where }),
      ]);
    
      const totalPages = Math.ceil(total / limit);
    
      return {
        data,
        meta: {
          total,
          page,
          limit,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
      };
    }

    async findBySlug(slug: string): Promise<ChallengeDetailResponseDto> {
    const challenge = await this.prisma.challenge.findFirst({
      where: {
        slug,
        isPublished: true,
        category: {
          isPublished: true,
        },
      },
      select: {
        id: true,
        title: true,
        slug: true,
        description: true,
        instructions: true,
        difficulty: true,
        xpReward: true,
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
          },
        },
        hints: {
          select: {
            id: true,
            content: true,
            sortOrder: true,
          },
          orderBy: {
            sortOrder: 'asc',
          },
        },
      },
    });
  
    if (!challenge) {
      throw new NotFoundException('Challenge not found');
    }
  
    return challenge;
     } 
     async startChallenge(
       slug: string,
       userId: string,
  ): Promise<StartChallengeResponseDto> {
    if (!slug?.trim()) {
      throw new NotFoundException('Challenge not found');
    }
    if (!userId?.trim()) {
      throw new UnauthorizedException('Invalid authenticated user');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Find published challenge.
        const challenge = await tx.challenge.findFirst({
          where: {
            slug: slug.trim(),
            isPublished: true,
            category: {
              isPublished: true,
            },
          },
          select: {
            id: true,
            title: true,
            slug: true,
            difficulty: true,
            xpReward: true,
            executionTimeoutSeconds: true,
          },
        });
  
        if (!challenge) {
          throw new NotFoundException('Challenge not found');
        }
  
        // Create or update progress.
        const progress = await tx.challengeProgress.upsert({
          where: {
            userId_challengeId: {
              userId,
              challengeId: challenge.id,
            },
          },
          create: {
            userId,
            challengeId: challenge.id,
            status: 'IN_PROGRESS',
            attemptsCount: 1,
            lastAttemptAt: new Date(),
          },
          update: {
            attemptsCount: {
              increment: 1,
            },
            lastAttemptAt: new Date(),
          },
          select: {
            id: true,
            status: true,
            attemptsCount: true,
            bestScore: true,
            earnedXp: true,
            startedAt: true,
            lastAttemptAt: true,
            completedAt: true,
          },
        });
  
        // Always create a new attempt.
        const attempt = await tx.challengeAttempt.create({
          data: {
            userId,
            challengeId: challenge.id,
          },
          select: {
            id: true,
            score: true,
            isCompleted: true,
            startedAt: true,
            completedAt: true,
            createdAt: true,
          },
        });
  
        return {
          message: 'Challenge started successfully',
          data: {
            challenge,
            attempt,
            progress,
          },
        };
      });
    } catch (error: unknown) {
      // Preserve expected NestJS exceptions.
      if (
        error instanceof NotFoundException ||
        error instanceof UnauthorizedException ||
        error instanceof ConflictException
      ) {
        throw error;
      }
  
      // Handle Prisma unique constraint violations.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A conflicting challenge operation occurred. Please retry.',
        );
      }
  
      // Let NestJS handle unexpected errors.
      throw error;
    }
     }
     
  

  
    
}
