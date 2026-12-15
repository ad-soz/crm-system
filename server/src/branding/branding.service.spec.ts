import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { BrandingService, cleanNavOrder } from './branding.service';
import { DEFAULT_ORG_NAME, NAV_ORDER_KEY, ORG_NAME_KEY } from './branding.constants';

describe('BrandingService', () => {
  let service: BrandingService;
  let prisma: any;
  let rows: Record<string, string>;

  beforeEach(async () => {
    rows = {};
    prisma = {
      appSetting: {
        findUnique: jest.fn(async ({ where }: any) => (where.key in rows ? { key: where.key, value: rows[where.key] } : null)),
        upsert: jest.fn(async ({ where, create }: any) => void (rows[where.key] = create.value)),
        deleteMany: jest.fn(async ({ where }: any) => void delete rows[where.key]),
      },
    };
    const module = await Test.createTestingModule({
      providers: [BrandingService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(BrandingService);
  });

  describe('name', () => {
    it('shows "CRM System" until a name is saved', async () => {
      expect(DEFAULT_ORG_NAME).toBe('CRM System');
      expect(await service.getName()).toBe('CRM System');
    });

    it('shows the saved name', async () => {
      rows[ORG_NAME_KEY] = 'Acme Sales';
      expect(await service.getName()).toBe('Acme Sales');
    });

    it('falls back to the default if the saved value is blank', async () => {
      rows[ORG_NAME_KEY] = '   ';
      expect(await service.getName()).toBe('CRM System');
    });

    it('saves a name with the spaces around it removed', async () => {
      expect(await service.setName('  Acme Sales  ')).toBe('Acme Sales');
      expect(rows[ORG_NAME_KEY]).toBe('Acme Sales');
    });

    it('goes back to the default when the name is cleared', async () => {
      rows[ORG_NAME_KEY] = 'Acme Sales';
      expect(await service.setName('   ')).toBe('CRM System');
      expect(ORG_NAME_KEY in rows).toBe(false);
    });
  });

  describe('menu order', () => {
    it('is empty (the default order) until one is saved', async () => {
      expect(await service.getNavOrder()).toEqual([]);
    });

    it('saves and returns the order', async () => {
      expect(await service.setNavOrder(['deals', 'people', 'dashboard'])).toEqual(['deals', 'people', 'dashboard']);
      expect(JSON.parse(rows[NAV_ORDER_KEY])).toEqual(['deals', 'people', 'dashboard']);
      expect(await service.getNavOrder()).toEqual(['deals', 'people', 'dashboard']);
    });

    it('goes back to the default order when given an empty list', async () => {
      rows[NAV_ORDER_KEY] = JSON.stringify(['deals']);
      expect(await service.setNavOrder([])).toEqual([]);
      expect(NAV_ORDER_KEY in rows).toBe(false);
    });

    it('treats an unreadable saved order as not set', async () => {
      rows[NAV_ORDER_KEY] = 'not json';
      expect(await service.getNavOrder()).toEqual([]);
      rows[NAV_ORDER_KEY] = '{"a":1}';
      expect(await service.getNavOrder()).toEqual([]);
    });

    it('drops malformed and repeated keys', () => {
      expect(cleanNavOrder(['deals', 'deals', 'People', 'a b', 42, '', 'tasks'])).toEqual(['deals', 'tasks']);
      expect(cleanNavOrder('deals')).toEqual([]);
      expect(cleanNavOrder(null)).toEqual([]);
    });
  });

  describe('update', () => {
    it('returns the name and the order together', async () => {
      expect(await service.get()).toEqual({ name: 'CRM System', navOrder: [] });
    });

    it('changes only the name when only the name is sent', async () => {
      rows[NAV_ORDER_KEY] = JSON.stringify(['deals', 'people']);
      expect(await service.update({ name: 'Acme' })).toEqual({ name: 'Acme', navOrder: ['deals', 'people'] });
    });

    it('changes only the order when only the order is sent', async () => {
      rows[ORG_NAME_KEY] = 'Acme';
      expect(await service.update({ navOrder: ['tasks', 'deals'] })).toEqual({ name: 'Acme', navOrder: ['tasks', 'deals'] });
    });

    it('changes both when both are sent, and neither when nothing is', async () => {
      expect(await service.update({ name: 'Acme', navOrder: ['deals'] })).toEqual({ name: 'Acme', navOrder: ['deals'] });
      expect(await service.update({})).toEqual({ name: 'Acme', navOrder: ['deals'] });
    });
  });
});