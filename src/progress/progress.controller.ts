import {
    Controller,
    Get,
    Req,
    UseGuards,
  } from '@nestjs/common';
  import {
    ApiBearerAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
  } from '@nestjs/swagger';
  
  import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
  import { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';
  import { ProgressService } from './progress.service';
  import { DashboardResponseDto } from './dto/dashboard-response.dto';
  
  @ApiTags('Progress')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Controller('progress')
  export class ProgressController {
    constructor(
      private readonly progressService: ProgressService,
    ) {}
  
    @Get('dashboard')
    @ApiOperation({
      summary: 'Get authenticated user dashboard',
      description:
        'Returns total XP, completed challenge counts by difficulty, and solved challenge history.',
    })
    @ApiOkResponse({
      description: 'Dashboard retrieved successfully',
      type: DashboardResponseDto,
    })
    getDashboard(
      @Req() req: AuthenticatedRequest,
    ): Promise<DashboardResponseDto> {
      return this.progressService.getDashboard(req.user.id);
    }
  }