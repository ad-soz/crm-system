import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { CompaniesService } from './companies.service';
import { PeopleService } from '../people/people.service';

// The "options" view of a list is what the dropdowns in the forms ask for: names only.
describe('list "options" view for dropdowns', () => {
  let prisma: any;
  let companies: CompaniesService;
  let people: PeopleService;

  beforeEach(async () => {
    prisma = {
      company: { findMany: jest.fn().mockResolvedValue([{ id: 'c1', name: 'Acme' }]), count: jest.fn().mockResolvedValue(1) },
      person: { findMany: jest.fn().mockResolvedValue([{ id: 'p1', firstName: 'Ann', lastName: 'Lee' }]), count: jest.fn().mockResolvedValue(1) },
    };
    const module = await Test.createTestingModule({
      providers: [CompaniesService, PeopleService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    companies = module.get(CompaniesService);
    people = module.get(PeopleService);
  });

  it('companies: asks the database for the id and name only, in name order', async () => {
    const result = await companies.findAll(1, 500, undefined, true);
    const args = prisma.company.findMany.mock.calls[0][0];
    expect(args.select).toEqual({ id: true, name: true });
    expect(args.include).toBeUndefined();
    expect(args.orderBy).toEqual({ name: 'asc' });
    expect(args.take).toBe(500);
    expect(result).toEqual({ data: [{ id: 'c1', name: 'Acme' }], total: 1, page: 1, limit: 500, totalPages: 1 });
  });

  it('companies: still honours a search', async () => {
    await companies.findAll(1, 500, 'ac', true);
    expect(prisma.company.findMany.mock.calls[0][0].where).toEqual({ name: { contains: 'ac' } });
  });

  it('companies: the full list is unchanged when options are not asked for', async () => {
    prisma.company.findMany.mockResolvedValue([]);
    await companies.findAll(1, 20);
    const args = prisma.company.findMany.mock.calls[0][0];
    expect(args.select).toBeUndefined();
    expect(args.include).toEqual({ industries: { include: { industry: true } }, _count: { select: { people: true, deals: true } } });
  });

  it('people: asks the database for the id, name and company id only, in the usual order', async () => {
    const result = await people.findAll(1, 500, undefined, undefined, true);
    const args = prisma.person.findMany.mock.calls[0][0];
    expect(args.select).toEqual({ id: true, firstName: true, lastName: true, companyId: true });
    expect(args.include).toBeUndefined();
    expect(args.orderBy).toEqual({ createdAt: 'desc' });
    expect(result.data).toEqual([{ id: 'p1', firstName: 'Ann', lastName: 'Lee' }]);
  });

  it('people: still honours a search and a company filter', async () => {
    await people.findAll(1, 500, 'ann', 'c1', true);
    const where = prisma.person.findMany.mock.calls[0][0].where;
    expect(where.companyId).toBe('c1');
    expect(where.OR).toHaveLength(3);
  });

  it('people: the full list still includes the company and owner', async () => {
    await people.findAll(1, 20);
    const args = prisma.person.findMany.mock.calls[0][0];
    expect(args.select).toBeUndefined();
    expect(Object.keys(args.include)).toEqual(['company', 'owner']);
  });
});
