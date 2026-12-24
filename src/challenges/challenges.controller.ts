
import {
    Controller,
    Get,
    Post,
    Query,
    Req,
    UseGuards,
  } from '@nestjs/common';
  import { Param } from '@nestjs/common';
import {
    ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiParam,
} from '@nestjs/swagger';
import { GetChallengeBySlugParamDto } from './dto/get-challenge-by-slug-param.dto';
import { ChallengeDetailResponseDto } from './dto/challenge-detail-response.dto';
  import {
      ApiBearerAuth,
    ApiOperation,
    ApiTags,
  } from '@nestjs/swagger';
  import { ChallengesService } from './challenges.service';
  import { GetChallengesQueryDto } from "./dto/category.dto"
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { StartChallengeResponseDto } from './dto/start-challenge-response.dto';
import { AuthenticatedRequest } from 'src/auth/interfaces/authenticated-request.interface';
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiTags('Challenges')
  @Controller('challenges')
  export class ChallengesController {
    constructor(
      private readonly challengesService: ChallengesService,
    ) {}
  
    @Get()
    @ApiOperation({
      summary: 'Get published challenges with pagination',
    })
    findAll(
      @Query() query: GetChallengesQueryDto,
      @Req() req: AuthenticatedRequest,
    ) {
      return this.challengesService.findAll(query,);
    }

    @Get(':slug')
@ApiOperation({
  summary: 'Get challenge details by slug',
  description:
    'Returns a published challenge with its category and ordered hints.',
})
@ApiParam({
  name: 'slug',
  description: 'Unique challenge slug',
  example: 'linux-list-files',
})
@ApiOkResponse({
  description: 'Challenge details retrieved successfully',
  type: ChallengeDetailResponseDto,
})
@ApiNotFoundResponse({
  description: 'Challenge not found or not published',
})
findBySlug(@Param() params: GetChallengeBySlugParamDto) {
  return this.challengesService.findBySlug(params.slug);
}
@Post(':slug/start')
@ApiOperation({
  summary: 'Start a challenge',
})
@ApiCreatedResponse({
  description: 'Challenge attempt created successfully',
  type: StartChallengeResponseDto,
})
@ApiNotFoundResponse({
  description: 'Challenge not found',
})
startChallenge(
  @Param() params: GetChallengeBySlugParamDto,
  @Req() req: AuthenticatedRequest,
): Promise<StartChallengeResponseDto> {
  return this.challengesService.startChallenge(
    params.slug,
    req.user.id,
  );
}




  
  }

