
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomBytes, createHash } from 'crypto';
import { Prisma } from '../generated/prisma/client';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async createSession(
    tx: Prisma.TransactionClient,
    user: { id: string; email: string; name: string },
  ) {
    // const accessToken = await this.jwtService.signAsync({
    //   sub: user.id,
    //   email: user.email,
    //   sid: session.id,
    // });

    const refreshToken = randomBytes(64).toString('hex');

    const refreshTokenHash = createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    const refreshDays = Number(
      this.configService.get('JWT_REFRESH_EXPIRES_IN_DAYS', 7),
    );

    const expiresAt = new Date(
      Date.now() + refreshDays * 24 * 60 * 60 * 1000,
    );
   // create session 
    const session = await tx.session.create({
        data: {
          userId: user.id,
          refreshTokenHash,
          expiresAt,
        },
      });
    //  Generate access token with session ID
  const accessToken = await this.jwtService.signAsync({
    sub: user.id,
    email: user.email,
    sid: session.id,
  });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }
  /* use to refresh the access token " */

  async rotateSession(
    tx: Prisma.TransactionClient,
    refreshToken: string,
  ) {
    const oldTokenHash = createHash('sha256')
      .update(refreshToken)
      .digest('hex');
  
    const session = await tx.session.findUnique({
      where: {
        refreshTokenHash: oldTokenHash,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
          },
        },
      },
    });
  
    const now = new Date();
  
    if (
      !session ||
      session.revokedAt ||
      session.expiresAt <= now
    ) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  
    const newRefreshToken = randomBytes(64).toString('hex');
  
    const newRefreshTokenHash = createHash('sha256')
      .update(newRefreshToken)
      .digest('hex');
  
    const refreshDays = Number(
      this.configService.get('JWT_REFRESH_EXPIRES_IN_DAYS') ?? 7,
    );
  
    const expiresAt = new Date(
      Date.now() + refreshDays * 24 * 60 * 60 * 1000,
    );
  
    // Conditional update prevents the same refresh token
    // from being used successfully twice.
    const updated = await tx.session.updateMany({
      where: {
        id: session.id,
        refreshTokenHash: oldTokenHash,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: {
        refreshTokenHash: newRefreshTokenHash,
        expiresAt,
      },
    });
  
    if (updated.count !== 1) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  
    const accessToken = await this.jwtService.signAsync({
      sub: session.user.id,
      email: session.user.email,
      sid: session.id,
    });
  
    return {
      accessToken,
      refreshToken: newRefreshToken,
      tokenType: 'Bearer',
      expiresIn: 900,
    };
  }
/*  revoke the token when the user logout  */
  async revokeSession(
    tx: Prisma.TransactionClient,
    refreshToken: string,
  ) {
    const refreshTokenHash = createHash('sha256')
      .update(refreshToken)
      .digest('hex');
  
    const result = await tx.session.updateMany({
      where: {
        refreshTokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  
    return result.count;
  }
}
