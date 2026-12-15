
import { ApiProperty } from '@nestjs/swagger';


export class ChallengeCategoryResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  slug: string;

  @ApiProperty({ nullable: true })
  description: string | null;
}

export class ChallengeHintResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  content: string;

  @ApiProperty()
  sortOrder: number;
}

export class ChallengeDetailResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  slug: string;

  @ApiProperty()
  description: string;

  @ApiProperty()
  instructions: string;

  @ApiProperty({
    enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'],
    example: 'BEGINNER',
  })
  difficulty: string;

  @ApiProperty({ example: 50 })
  xpReward: number;

  @ApiProperty({ type: ChallengeCategoryResponseDto })
  category: ChallengeCategoryResponseDto;

  @ApiProperty({
    type: [ChallengeHintResponseDto],
  })
  hints: ChallengeHintResponseDto[];
}
