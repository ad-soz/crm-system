import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateApprovalGateDto {
  @IsString()
  @IsNotEmpty()
  releaseId!: string;

  @IsString()
  @IsNotEmpty()
  gateType!: string;

  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  comments?: string;

  @IsOptional()
  approved?: boolean;
}
