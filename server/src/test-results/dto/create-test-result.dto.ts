import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateTestResultDto {
  @IsString()
  @IsNotEmpty()
  releaseId!: string;

  @IsString()
  @IsNotEmpty()
  testName!: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  errorMessage?: string;

  @IsOptional()
  @IsString()
  linkedIssueId?: string;
}
