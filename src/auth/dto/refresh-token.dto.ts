import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    example: 'your-refresh-token',
    description: 'Refresh token received during login or registration',
  })
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}