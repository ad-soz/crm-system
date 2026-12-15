import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { BrandingService } from './branding.service';
import { DEFAULT_ORG_NAME, ORG_NAME_KEY } from './branding.constants';

describe('BrandingService', () => {
  let service: BrandingService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      appSetting: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn(),
        deleteMany: jest.fn(),
      },
    };
    const module = await Test.createTestingModule({
      providers: [BrandingService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(BrandingService);
  });

  it('shows "CRM System" until a name is saved', async () => {
    expect(DEFAULT_ORG_NAME).toBe('CRM System');
    expect(await service.getName()).toBe('CRM System');
  });

  it('shows the saved name', async () => {
    prisma.appSetting.findUnique.mockResolvedValue({ value: 'Acme Sales' });
    expect(await service.getName()).toBe('Acme Sales');
    expect(prisma.appSetting.findUnique).toHaveBeenCalledWith({ where: { key: ORG_NAME_KEY } });
  });

  it('falls back to the default if the saved value is blank', async () => {
    prisma.appSetting.findUnique.mockResolvedValue({ value: '   ' });
    expect(await service.getName()).toBe('CRM System');
  });

  it('saves a name with the spaces around it removed', async () => {
    expect(await service.setName('  Acme Sales  ')).toBe('Acme Sales');
    expect(prisma.appSetting.upsert).toHaveBeenCalledWith({
      where: { key: ORG_NAME_KEY },
      create: { key: ORG_NAME_KEY, value: 'Acme Sales' },
      update: { value: 'Acme Sales' },
    });
  });

  it('goes back to the default when the name is cleared', async () => {
    expect(await service.setName('   ')).toBe('CRM System');
    expect(prisma.appSetting.deleteMany).toHaveBeenCalledWith({ where: { key: ORG_NAME_KEY } });
    expect(prisma.appSetting.upsert).not.toHaveBeenCalled();
  });
});