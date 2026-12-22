
import {
    Body,
    Controller,
    Param,
    Post,
    Req,
    UseGuards,
    Get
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

@Get('/:attemptId/executions/:executionId/status')
async getExecutionStatus(
  @Param('attemptId') attemptId: string,
  @Param('executionId') executionId: string,
) {
  return this.attemptsService.getExecutionStatus(
    attemptId,
    executionId,
  );
}
@Post(':attemptId/evaluate')
@ApiOperation({
  summary: 'Submit a challenge attempt for evaluation',
  description: 'Queues filesystem checks against the attempt sandbox.',
})
async submitEvaluation(
  @Param('attemptId') attemptId: string,
  @Req() req: AuthenticatedRequest,
) {
  return this.attemptsService.submitEvaluation(
    attemptId,
    req.user.id,
  );
}

@Get(':attemptId/evaluation-status')
async getEvaluationStatus(
  @Param('attemptId') attemptId: string,
  @Req() req: AuthenticatedRequest,
) {
  return this.attemptsService.getEvaluationStatus(
    attemptId,
    req.user.id,
  );
}
  }
  