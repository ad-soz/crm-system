import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ThemePrefsDto } from './theme-prefs.dto';

const check = (preset: string) => validate(plainToInstance(ThemePrefsDto, { preset }));

describe('ThemePrefsDto presets', () => {
  it('accepts Teal', async () => {
    expect(await check('teal')).toEqual([]);
  });

  it('still accepts the other presets', async () => {
    for (const preset of ['slate', 'blue', 'green', 'violet', 'rose', 'orange']) {
      expect(await check(preset)).toEqual([]);
    }
  });

  it('still refuses a preset that does not exist', async () => {
    expect(await check('neon')).toHaveLength(1);
  });
});