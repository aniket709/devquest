import {
    ExecutionContext,
    ForbiddenException,
    Injectable,
  } from '@nestjs/common';
  import { AuthenticatedRequest } from '../interfaces/authenticated-request.interface';
  import { JwtAuthGuard } from './jwt-auth.guard';
  
  @Injectable()
  export class AdminGuard extends JwtAuthGuard {
    async canActivate(context: ExecutionContext): Promise<boolean> {
      // First execute JWT authentication
      const authenticated = await super.canActivate(context);
  
      if (!authenticated) {
        return false;
      }
  
      // Then check the database-backed role
      const request = context
        .switchToHttp()
        .getRequest<AuthenticatedRequest>();
  
      if (request.user?.role !== 'ADMIN') {
        throw new ForbiddenException('Admin access required');
      }
  
      return true;
    }
  }