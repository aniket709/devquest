
import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class ExecuteCommandDto {
  @ApiProperty({
    description: 'Linux command to execute in the challenge terminal.',
    example: 'find . -name "*.log"',
    maxLength: 4096,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  @Matches(/\S/, {
    message: 'Command must contain at least one non-whitespace character',
  })
  @Matches(/^[^\u0000]*$/, {
    message: 'Command must not contain null characters',
  })
  command: string;
}
