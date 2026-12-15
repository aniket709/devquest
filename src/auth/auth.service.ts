import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { PrismaService } from "src/prisma/prisma.service";
import { RegisterDto } from "./dto/register.dto";
import * as bcrypt from 'bcrypt';
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { TokenService } from "./token.service";
import { LoginDto } from "./dto/login.dto";
import {RefreshTokenDto} from "./dto/refresh-token.dto"
import { LogoutDto } from "./dto/logout.dto";
import { GoogleLoginDto } from './dto/google-login.dto';
import { OAuth2Client } from 'google-auth-library';

@Injectable()

export class AuthService{
    private readonly googleClient = new OAuth2Client();
    constructor(
        private readonly prisma: PrismaService,
        private readonly tokenService: TokenService,
        private readonly configService: ConfigService,
    ){}

    async register(dto: RegisterDto) {
        const email = dto.email.trim().toLowerCase();
    
        const existingUser = await this.prisma.user.findUnique({
          where: { email },
        });
    
        if (existingUser) {
          throw new ConflictException('Email already registered');
        }
    
        if (Buffer.byteLength(dto.password, 'utf8') > 72) {
          throw new ConflictException(
            'Password cannot exceed 72 bytes',
          );
        }
    
        const passwordHash = await bcrypt.hash(dto.password, 12);
    
        return this.prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              name: dto.name.trim(),
              email,
              passwordHash,
            },
            select: {
              id: true,
              name: true,
              email: true,
              createdAt: true,
            },
          });
    
          const tokens = await this.tokenService.createSession(tx, user);
    
          return {
            message: 'Account created successfully',
            user,
            ...tokens,
          };
        });
      }

      async login(dto: LoginDto) {
        const email = dto.email.trim().toLowerCase();
      
        const user = await this.prisma.user.findUnique({
          where: { email },
        });
      
        // Google-only accounts have no passwordHash.
        // Use the same error for both cases to avoid revealing account details.
        if (!user || !user.passwordHash) {
          throw new UnauthorizedException('Invalid email or password');
        }
      
        const isPasswordValid = await bcrypt.compare(
          dto.password,
          user.passwordHash,
        );
      
        if (!isPasswordValid) {
          throw new UnauthorizedException('Invalid email or password');
        }
      
        const tokens = await this.prisma.$transaction(async (tx) => {
          return this.tokenService.createSession(tx,user) 
        });

       
      
        const { passwordHash, ...safeUser } = user;
      
        return {
          message: 'Login successful',
          user: safeUser,
          ...tokens,
        };
      }

      async refresh(dto: RefreshTokenDto) {
        return this.prisma.$transaction(async (tx) => {
          return this.tokenService.rotateSession(tx, dto.refreshToken);
        });
      }

      async logout(dto: LogoutDto) {
        await this.prisma.$transaction(async (tx) => {
          await this.tokenService.revokeSession(tx, dto.refreshToken);
        });
      
        return {
          message: 'Logout successful',
        };
      }
      async googleLogin(dto: GoogleLoginDto) {
        const clientId = this.configService.getOrThrow<string>(
          'GOOGLE_CLIENT_ID',
        );
      
        // 1. Verify Google's ID token
        let payload;
      
        try {
          const ticket = await this.googleClient.verifyIdToken({
            idToken: dto.idToken,
            audience: clientId,
          });
      
          payload = ticket.getPayload();
        } catch {
          throw new UnauthorizedException('Invalid Google ID token');
        }
      
        if (!payload || !payload.sub || !payload.email || payload.email_verified !== true) {
          throw new UnauthorizedException('Google account email is not verified');
        }
      
        const googleId = payload.sub;
        const email = payload.email.trim().toLowerCase();
        const name = payload.name || email.split('@')[0];
      
        // 2. Find existing Google account or matching email account
        const existingUser = await this.prisma.user.findFirst({
          where: {
            OR: [
              { googleId },
              { email },
            ],
          },
        });
      
        if (existingUser?.googleId && existingUser.googleId !== googleId) {
          throw new ConflictException('This email is linked to another Google account');
        }
      
        // 3. Create or update user and create session atomically
        try {
          return await this.prisma.$transaction(async (tx) => {
            let user;
      
            if (existingUser) {
              user = await tx.user.update({
                where: { id: existingUser.id },
                data: {
                  googleId,
                  emailVerified: true,
                },
                select: {
                  id: true,
                  name: true,
                  email: true,
                  createdAt: true,
                },
              });
            } else {
              user = await tx.user.create({
                data: {
                  name,
                  email,
                  googleId,
                  emailVerified: true,
                },
                select: {
                  id: true,
                  name: true,
                  email: true,
                  createdAt: true,
                },
              });
            }
      
            const tokens = await this.tokenService.createSession(tx, user);
      
            return {
              message: 'Google login successful',
              user,
              ...tokens,
            };
          });
        } catch (error) {
          if (
            error.code === 'P2002'
          ) {
            throw new ConflictException('Google account is already linked');
          }
      
          throw error;
        }
      }
}