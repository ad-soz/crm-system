import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createTestUser, bearer, deleteTestUsers, TestUser } from './helpers';

describe('Settings > Test data: clean up sample data (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: TestUser;
  let rep: TestUser;
  // Real records a test makes by hand, removed afterwards even if the test fails.
  const made = { contactId: '', dealId: '', personId: '', companyId: '' };
  const http = () => request(app.getHttpServer());
  const as = (who: TestUser) => ({
    get: (url: string) => http().get(url).set(bearer(who)),
    post: (url: string, body: object = {}) => http().post(url).set(bearer(who)).send(body),
    put: (url: string, body: object) => http().put(url).set(bearer(who)).send(body),
  });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = await createTestUser(app, prisma, 'ADMIN');
    rep = await createTestUser(app, prisma, 'SALES_REP');
  });

  afterEach(async () => {
    await prisma.contact.deleteMany({ where: { id: made.contactId } });
    await prisma.deal.deleteMany({ where: { id: made.dealId } });
    await as(admin).post('/api/setup/test-data/cleanup', { keep: 0 });
    await prisma.person.deleteMany({ where: { id: made.personId } });
    await prisma.company.deleteMany({ where: { id: made.companyId } });
    Object.assign(made, { contactId: '', dealId: '', personId: '', companyId: '' });
  }, 120_000);

  afterAll(async () => {
    await deleteTestUsers(prisma, [admin, rep]);
    await app.close();
  });

  it('refuses anyone who is not signed in or cannot manage users', async () => {
    await http().get('/api/setup/test-data').expect(401);
    await as(rep).get('/api/setup/test-data').expect(403);
    await as(rep).post('/api/setup/test-data/cleanup').expect(403);
    await as(rep).put('/api/setup/test-data/keep', { keep: 10 }).expect(403);
  });

  it('saves the number to keep, 50 to start with, and refuses nonsense', async () => {
    expect((await as(admin).get('/api/setup/test-data').expect(200)).body).toMatchObject({ keep: 50, defaultKeep: 50 });
    await as(admin).put('/api/setup/test-data/keep', { keep: 80 }).expect(200);
    expect((await as(admin).get('/api/setup/test-data').expect(200)).body.keep).toBe(80);
    await as(admin).put('/api/setup/test-data/keep', { keep: -1 }).expect(400);
    await as(admin).put('/api/setup/test-data/keep', { keep: 2.5 }).expect(400);
    await as(admin).put('/api/setup/test-data/keep', { keep: 'lots' }).expect(400);
    await as(admin).put('/api/setup/test-data/keep', { keep: 50 }).expect(200);
  });

  it('removes sample data down to about the number asked for, and never touches real records', async () => {
    // A real company, person and deal, made by hand: not sample data.
    const realCo = (await as(admin).post('/api/companies', { name: 'Real Co (keep me)' }).expect(201)).body;
    made.companyId = realCo.id;
    const realPerson = (await as(admin).post('/api/people', { firstName: 'Rae', lastName: 'Real', companyId: realCo.id }).expect(201)).body;
    made.personId = realPerson.id;
    const realDeal = (await as(admin).post('/api/deals', { title: 'Real deal', amount: 1, companyId: realCo.id, personId: realPerson.id }).expect(201)).body;

    made.dealId = realDeal.id;
    const before = {
      companies: await prisma.company.count(),
      deals: await prisma.deal.count(),
    };
    await as(admin).post('/api/setup/seed-data').expect(201);
    const status = (await as(admin).get('/api/setup/test-data').expect(200)).body;
    expect(status.tracked).toMatchObject({ companies: 1000, people: 1000, deals: 1000, contacts: 1000, tasks: 100 });

    // One sample company that a real contact refers to must survive the cleanup.
    const usedSample = await prisma.company.findFirst({ where: { id: { in: (await prisma.testDataRecord.findMany({ where: { entity: 'Company' }, select: { recordId: true } })).map((r) => r.recordId) } } });
    const realContact = await prisma.contact.create({
      data: { typeId: 'type-call', subject: 'Real contact about a sample company', companyId: usedSample!.id, personId: realPerson.id },
    });

    made.contactId = realContact.id;
    const res = await as(admin).post('/api/setup/test-data/cleanup', { keep: 50 }).expect(201);
    // 50 chosen, plus the one company a real contact belongs to.
    expect(res.body.kept.Company).toBe(51);
    for (const kind of ['Person', 'Deal', 'Contact']) {
      expect(res.body.kept[kind]).toBeGreaterThan(15);
      expect(res.body.kept[kind]).toBeLessThan(110);
    }
    expect(res.body.removed.Company).toBeGreaterThan(900);

    // Real records are all still there, and so is the sample company the real contact refers to.
    expect(await prisma.company.findUnique({ where: { id: realCo.id } })).not.toBeNull();
    expect(await prisma.person.findUnique({ where: { id: realPerson.id } })).not.toBeNull();
    expect(await prisma.deal.findUnique({ where: { id: realDeal.id } })).not.toBeNull();
    expect(await prisma.contact.findUnique({ where: { id: realContact.id } })).not.toBeNull();
    expect(await prisma.company.findUnique({ where: { id: usedSample!.id } })).not.toBeNull();

    // What is left still follows the rules: a deal's person is at the deal's company.
    const [row] = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*) AS n FROM deals d JOIN people p ON p.id = d.person_id WHERE d.company_id IS NOT p.company_id`;
    expect(Number(row.n)).toBe(0);

    // The tracking list matches what is left, and a second cleanup removes nothing more.
    const after = (await as(admin).get('/api/setup/test-data').expect(200)).body.tracked;
    expect(after.companies).toBe(res.body.kept.Company);
    const again = await as(admin).post('/api/setup/test-data/cleanup', { keep: 50 }).expect(201);
    expect(again.body.removed.Company).toBe(0);
    expect(again.body.removed.Deal).toBe(0);
    expect(await prisma.deal.count()).toBeLessThan(before.deals + 200);
    expect(await prisma.company.count()).toBeLessThan(before.companies + 200);

  }, 240_000);

  it('can remove all sample data when asked to keep none', async () => {
    await as(admin).post('/api/setup/seed-data').expect(201);
    await as(admin).post('/api/setup/test-data/cleanup', { keep: 0 }).expect(201);
    const tracked = (await as(admin).get('/api/setup/test-data').expect(200)).body.tracked;
    expect(tracked).toEqual({ companies: 0, people: 0, deals: 0, contacts: 0, tasks: 0 });
  }, 240_000);
});
