
import {
    Body,
    Controller,
    Param,
    Post,
    Req,
    UseGuards,
  } from '@nestjs/common';
  import {
    ApiBearerAuth,
    ApiBody,
    ApiOperation,
    ApiTags,
  } from '@nestjs/swagger';
  
  import { AttemptsService } from './attempts.service';
  import { ExecuteCommandDto } from './dto/execute-command.dto';
  import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
  import { AuthenticatedRequest } from '../auth/interfaces/authenticated-request.interface';
  
  @ApiTags('Attempts')
  @ApiBearerAuth()
  @Controller('attempts')
  @UseGuards(JwtAuthGuard)
  export class AttemptsController {
    constructor(
      private readonly attemptsService: AttemptsService,
    ) {}
  
    @Post(':attemptId/commands')
@ApiOperation({
  summary: 'Submit a Linux command for execution',
  description: 'Queues a Linux command for execution in the challenge attempt terminal.',
})
@ApiBody({
  type: ExecuteCommandDto,
})
async executeCommand(
  @Param('attemptId') attemptId: string,
  @Body() dto: ExecuteCommandDto,
  @Req() req: AuthenticatedRequest,
) {
  return this.attemptsService.executeCommand(
    dto,
    attemptId,
    req.user.id,
  );
}
  }
  