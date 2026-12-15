
import {
    IsInt,
    IsNotEmpty,
    IsString,
    Matches,
    Min,
  } from 'class-validator';
  
  // Execute command // 
  export class ExecuteCommandJobDto {
    @IsString()
    @IsNotEmpty()
    executionId: string;
  
    @IsString()
    @IsNotEmpty()
    attemptId: string;
  
    @IsString()
    @IsNotEmpty()
    userId: string;
  
    @IsString()
    @IsNotEmpty()
    challengeId: string;
  
    @IsInt()
    @Min(1)
    sequence: number;
  
    @IsString()
    @IsNotEmpty()
    @Matches(/\S/)
    command: string;
  }
  