import { IsString, Matches, MaxLength } from 'class-validator';
import { MAX_ORG_NAME_LENGTH } from '../branding.constants';

export class SetOrgNameDto {
  // Empty (or only spaces) means "go back to the default name".
  @IsString()
  @MaxLength(MAX_ORG_NAME_LENGTH)
  // No line breaks or other control characters: it is one line of text in the page header.
  @Matches(/^[^\u0000-\u001F\u007F]*$/, { message: 'name must be a single line of text' })
  name!: string;
}