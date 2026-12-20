import { IsBoolean, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';

export class CreateHierarchyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsString()
  typeId!: string;

  @IsOptional()
  @IsString()
  subtypeId?: string;
}

export class UpdateHierarchyDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsString()
  typeId?: string;

  /** null clears the sub-type. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  subtypeId?: string | null;

  /** false retires the hierarchy, true restores it. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AddMemberDto {
  @IsOptional()
  @IsString()
  personId?: string;

  @IsOptional()
  @IsString()
  companyId?: string;

  /** The placement to sit under; leave out for the top level. */
  @IsOptional()
  @IsString()
  parentId?: string;
}

export class MoveMemberDto {
  /** The placement to sit under; null for the top level. */
  @ValidateIf((_, v) => v !== null)
  @IsString()
  parentId!: string | null;
}
