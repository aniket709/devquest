import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({
    example: false,
    description: 'Set false to suspend or true to reactivate the account',
  })
  @IsBoolean()
  isActive: boolean;
}