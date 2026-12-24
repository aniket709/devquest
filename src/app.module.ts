import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CategoriesModule } from './categories/categories.module';
import { ChallengesModule } from './challenges/challenges.module';
import { AttemptsModule } from './attempts/attempts.module';
import { ProgressModule } from './progress/progress.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { ConfigModule } from '@nestjs/config';
import { AdminUsersController } from './admin/users/admin-users.controller';
import { AdminModule } from './admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    PrismaModule,
     RedisModule,
      AuthModule,
       UsersModule,
        CategoriesModule,
         ChallengesModule,
          AttemptsModule,
           ProgressModule,
            LeaderboardModule,
            AdminModule,
          ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
