import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsString, ValidateNested } from 'class-validator';

export class StageRuleDto {
  @IsString()
  stageId!: string;

  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  requiresStageIds!: string[];
}

export class SetStageRulesDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => StageRuleDto)
  rules!: StageRuleDto[];
}
