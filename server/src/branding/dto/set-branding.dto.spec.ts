import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { SetBrandingDto } from './set-branding.dto';

const check = (body: unknown) => validate(plainToInstance(SetBrandingDto, body));

describe('SetBrandingDto', () => {
  describe('name', () => {
    it('accepts an ordinary name, including accents and punctuation', async () => {
      expect(await check({ name: 'Müller & Sons – Sales (UK)' })).toEqual([]);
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

    it('refuses a name that is not text', async () => {
      expect((await check({ name: 42 })).length).toBeGreaterThan(0);
    });
  });

  describe('navOrder', () => {
    it('accepts a list of menu item keys', async () => {
      expect(await check({ navOrder: ['deals', 'people', 'dashboard'] })).toEqual([]);
    });

    it('accepts an empty list, which means "use the default order"', async () => {
      expect(await check({ navOrder: [] })).toEqual([]);
    });

    it('refuses a repeated key', async () => {
      expect((await check({ navOrder: ['deals', 'deals'] })).length).toBeGreaterThan(0);
    });

    it('refuses keys that are not short lowercase words', async () => {
      for (const bad of ['Deals', 'a b', '<script>', '', '1deals', 'x'.repeat(31)]) {
        expect((await check({ navOrder: [bad] })).length).toBeGreaterThan(0);
      }
    });

    it('refuses a list that is too long, or not a list', async () => {
      const many = Array.from({ length: 31 }, (_, i) => `item${i}`);
      expect((await check({ navOrder: many })).length).toBeGreaterThan(0);
      expect((await check({ navOrder: 'deals' })).length).toBeGreaterThan(0);
    });
  });

  it('accepts either field alone, or both, or neither', async () => {
    expect(await check({ name: 'Acme' })).toEqual([]);
    expect(await check({ navOrder: ['deals'] })).toEqual([]);
    expect(await check({ name: 'Acme', navOrder: ['deals'] })).toEqual([]);
    expect(await check({})).toEqual([]);
  });
});