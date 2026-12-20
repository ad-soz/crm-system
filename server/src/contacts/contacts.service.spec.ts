import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ContactsService } from './contacts.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReferenceDataService } from '../reference-data/reference-data.service';

describe('ContactsService', () => {
  let service: ContactsService;
  let prisma: any;
  let ref: any;

  beforeEach(async () => {
    prisma = {
      contact: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      person: { findUnique: jest.fn() },
      deal: { findUnique: jest.fn() },
      company: { findUnique: jest.fn() },
    };
    ref = { defaultId: jest.fn().mockResolvedValue('type-call') };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContactsService,
        { provide: PrismaService, useValue: prisma },
        { provide: ReferenceDataService, useValue: ref },
      ],
    }).compile();

    service = module.get(ContactsService);
  });

  it('creates a contact for a person, defaulting the type', async () => {
    prisma.person.findUnique.mockResolvedValue({ id: 'c1' });
    prisma.contact.create.mockResolvedValue({ id: '1' });
    await service.create({ subject: 'Call', personId: 'c1' }, 'user-1');
    expect(ref.defaultId).toHaveBeenCalledWith('contactType');
    expect(prisma.contact.create.mock.calls[0][0].data.typeId).toBe('type-call');
  });

  it('creates a contact for a deal with an explicit type id', async () => {
    prisma.deal.findUnique.mockResolvedValue({ id: 'd1' });
    prisma.contact.create.mockResolvedValue({ id: '1' });
    await service.create({ typeId: 'type-meeting', subject: 'Demo', dealId: 'd1' }, 'user-1');
    expect(ref.defaultId).not.toHaveBeenCalled();
    expect(prisma.contact.create.mock.calls[0][0].data.typeId).toBe('type-meeting');
  });

  it('rejects a contact with no person or deal', async () => {
    await expect(service.create({ subject: 'Orphan' }, 'user-1')).rejects.toThrow(BadRequestException);
  });

  describe('who and what a contact is about', () => {
    const data = () => prisma.contact.create.mock.calls[0][0].data;

    beforeEach(() => {
      prisma.contact.create.mockResolvedValue({ id: '1' });
    });

    it('logs a contact made from a deal against the deal, its person and its company', async () => {
      prisma.deal.findUnique.mockResolvedValue({ id: 'd1', personId: 'p1', companyId: 'co1' });
      prisma.person.findUnique.mockResolvedValue({ id: 'p1', firstName: 'Ann', lastName: 'Lee', companyId: 'co1' });
      await service.create({ subject: 'Note', dealId: 'd1' }, 'user-1');
      expect(data()).toMatchObject({ dealId: 'd1', personId: 'p1', companyId: 'co1', userId: 'user-1' });
    });

    it("leaves off the deal's person when they are not at the deal's company", async () => {
      // A link made before the rule; it is not copied onto new contacts.
      prisma.deal.findUnique.mockResolvedValue({ id: 'd1', personId: 'p1', companyId: 'co1' });
      prisma.person.findUnique.mockResolvedValue({ id: 'p1', firstName: 'Ann', lastName: 'Lee', companyId: 'co-other' });
      await service.create({ subject: 'Note', dealId: 'd1' }, 'user-1');
      expect(data()).toMatchObject({ dealId: 'd1', personId: undefined, companyId: 'co1' });
    });

    it("leaves off the deal's person when the deal has no company", async () => {
      prisma.deal.findUnique.mockResolvedValue({ id: 'd1', personId: 'p1', companyId: null });
      prisma.person.findUnique.mockResolvedValue({ id: 'p1', firstName: 'Ann', lastName: 'Lee', companyId: 'co2' });
      await service.create({ subject: 'Note', dealId: 'd1' }, 'user-1');
      expect(data()).toMatchObject({ dealId: 'd1', personId: undefined, companyId: undefined });
    });

    it("refuses a chosen person who is not at the deal's company, and says why", async () => {
      prisma.deal.findUnique.mockResolvedValue({ id: 'd1', personId: null, companyId: 'co1' });
      prisma.person.findUnique.mockResolvedValue({ id: 'p9', firstName: 'Ann', lastName: 'Lee', companyId: 'co2' });
      prisma.company.findUnique.mockResolvedValue({ name: 'Acme' });
      await expect(service.create({ subject: 'Note', dealId: 'd1', personId: 'p9' }, 'user-1')).rejects.toThrow(
        "Ann Lee isn't at Acme, the company on this deal.",
      );
      expect(prisma.contact.create).not.toHaveBeenCalled();
    });

    it('refuses a chosen person with no company on a deal', async () => {
      prisma.deal.findUnique.mockResolvedValue({ id: 'd1', personId: null, companyId: 'co1' });
      prisma.person.findUnique.mockResolvedValue({ id: 'p9', firstName: 'Ann', lastName: 'Lee', companyId: null });
      prisma.company.findUnique.mockResolvedValue({ name: 'Acme' });
      await expect(service.create({ subject: 'Note', dealId: 'd1', personId: 'p9' }, 'user-1')).rejects.toThrow(
        "Ann Lee isn't linked to a company, so they can't be linked to a deal at Acme.",
      );
    });

    it('keeps the person the caller names, and still takes the company from the deal', async () => {
      // A task about a deal can name a different person than the deal's own.
      prisma.deal.findUnique.mockResolvedValue({ id: 'd1', personId: 'p1', companyId: 'co1' });
      prisma.person.findUnique.mockResolvedValue({ id: 'p9', companyId: 'co1' });
      await service.create({ subject: 'Note', dealId: 'd1', personId: 'p9' }, 'user-1');
      expect(prisma.person.findUnique).toHaveBeenCalledWith({ where: { id: 'p9' } });
      expect(data()).toMatchObject({ dealId: 'd1', personId: 'p9', companyId: 'co1' });
    });

    it("logs a contact about a person alone against that person's company", async () => {
      prisma.person.findUnique.mockResolvedValue({ id: 'p1', companyId: 'co3' });
      await service.create({ subject: 'Note', personId: 'p1' }, 'user-1');
      expect(data()).toMatchObject({ personId: 'p1', companyId: 'co3' });
      expect(data().dealId).toBeUndefined();
    });

    it('leaves the company empty when neither the deal nor the person has one', async () => {
      prisma.deal.findUnique.mockResolvedValue({ id: 'd1', personId: null, companyId: null });
      await service.create({ subject: 'Note', dealId: 'd1' }, 'user-1');
      expect(data().companyId).toBeUndefined();
      expect(data().personId).toBeUndefined();
      expect(prisma.person.findUnique).not.toHaveBeenCalled();
    });

    it('refuses a deal that does not exist, and a person that does not exist', async () => {
      prisma.deal.findUnique.mockResolvedValue(null);
      await expect(service.create({ subject: 'Note', dealId: 'nope' }, 'user-1')).rejects.toThrow(/deal does not exist/);
      prisma.person.findUnique.mockResolvedValue(null);
      await expect(service.create({ subject: 'Note', personId: 'nope' }, 'user-1')).rejects.toThrow(/person does not exist/);
      expect(prisma.contact.create).not.toHaveBeenCalled();
    });

    it('returns the company with the contact, so the screen can say where it was logged', async () => {
      prisma.person.findUnique.mockResolvedValue({ id: 'p1', companyId: 'co3' });
      await service.create({ subject: 'Note', personId: 'p1' }, 'user-1');
      expect(prisma.contact.create.mock.calls[0][0].include.company).toEqual({ select: { id: true, name: true } });
    });
  });
  it('filters by type id', async () => {
    prisma.contact.findMany.mockResolvedValue([]);
    prisma.contact.count.mockResolvedValue(0);
    await service.findAll(1, 50, undefined, undefined, 'type-email');
    expect(prisma.contact.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { typeId: 'type-email' } }));
  });

  it('updates a contact subject', async () => {
    prisma.contact.findUnique.mockResolvedValue({ id: '1' });
    prisma.contact.update.mockResolvedValue({ id: '1', subject: 'Updated' });
    expect((await service.update('1', { subject: 'Updated' })).subject).toBe('Updated');
  });

  it('deletes a contact', async () => {
    prisma.contact.findUnique.mockResolvedValue({ id: '1' });
    prisma.contact.delete.mockResolvedValue({});
    expect((await service.remove('1')).success).toBe(true);
  });
});
