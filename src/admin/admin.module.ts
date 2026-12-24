import { Module } from '@nestjs/common';
import { AdminUsersController } from './users/admin-users.controller';
import { AdminUsersService } from './users/admin-users.service';
import { InfrastructureModule } from './infrastructure/infrastructure.module';

@Module({
    imports:[InfrastructureModule],
  controllers: [AdminUsersController],
  providers: [AdminUsersService],
})
export class AdminModule {}