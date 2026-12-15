import { ArrayMaxSize, ArrayUnique, IsArray, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { MAX_NAV_ITEMS, MAX_ORG_NAME_LENGTH, NAV_KEY_PATTERN } from '../branding.constants';

// Send the name, the menu order, or both. Whatever is left out stays as it was.
export class SetBrandingDto {
  // Empty (or only spaces) means "go back to the default name".
  @IsOptional()
  @IsString()
  @MaxLength(MAX_ORG_NAME_LENGTH)
  // No line breaks or other control characters: it is one line of text in the page header.
  @Matches(/^[^\u0000-\u001F\u007F]*$/, { message: 'name must be a single line of text' })
  name?: string;

  // Menu item keys, first to last. An empty list means "go back to the default order".
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_NAV_ITEMS)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(NAV_KEY_PATTERN, { each: true, message: 'navOrder must be a list of menu item keys' })
  navOrder?: string[];
}