import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { SetOrgNameDto } from './set-org-name.dto';

const check = (body: unknown) => validate(plainToInstance(SetOrgNameDto, body));

describe('SetOrgNameDto', () => {
  it('accepts an ordinary name, including accents and punctuation', async () => {
    expect(await check({ name: "Müller & Sons – Sales (UK)" })).toEqual([]);
  });

  it('accepts an empty name, which means "use the default"', async () => {
    expect(await check({ name: '' })).toEqual([]);
  });

  it('accepts exactly 60 characters, and refuses 61', async () => {
    expect(await check({ name: 'a'.repeat(60) })).toEqual([]);
    expect(await check({ name: 'a'.repeat(61) })).toHaveLength(1);
  });

  it('refuses line breaks and other control characters', async () => {
    expect(await check({ name: 'Acme\nSales' })).toHaveLength(1);
    expect(await check({ name: 'Acme\u0000' })).toHaveLength(1);
  });

  it('refuses a missing or non-text name', async () => {
    expect((await check({})).length).toBeGreaterThan(0);
    expect((await check({ name: 42 })).length).toBeGreaterThan(0);
  });
});