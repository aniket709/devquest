import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    Query,
    Req,
    UseGuards,
  } from '@nestjs/common';
  
  import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
  
  import { AdminGuard } from '../../auth/guards/admin.guard';
  import { AuthenticatedRequest } from '../../auth/interfaces/authenticated-request.interface';
  
  import { AdminUsersService } from './admin-users.service';
  import { AdminUsersQueryDto } from './dto/admin-users-query.dto';
  import { UpdateUserStatusDto } from './dto/update-user-status.dto';
  
  @ApiTags('Admin - Users')
  @ApiBearerAuth()
  @UseGuards(AdminGuard)
  @Controller('admin/users')
  export class AdminUsersController {
    constructor(
      private readonly adminUsersService: AdminUsersService,
    ) {}
  
    @Get()
    findAll(@Query() query: AdminUsersQueryDto) {
      return this.adminUsersService.findAll(query);
    }
    @Get(':id')
    findOne(@Param('id') id: string) {
      return this.adminUsersService.findOne(id);
    }
  
    @Patch(':id/status')
    updateUserStatus(
      @Param('id') id: string,
      @Body() dto: UpdateUserStatusDto,
      @Req() request: AuthenticatedRequest,
    ) {
      return this.adminUsersService.updateUserStatus(
        id,
        request.user.id,
        dto.isActive,
        request.ip,
        request.headers['user-agent'],
      );
    }
  }