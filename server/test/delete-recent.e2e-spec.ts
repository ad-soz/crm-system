import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createTestUser, bearer, TestUser } from './helpers';

const DAY = 24 * 60 * 60 * 1000;

describe('Settings > Test data: delete recent records (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: TestUser;
  let rep: TestUser;
  const http = () => request(app.getHttpServer());

  // Everything in the shared test database was made moments ago, so deleting "recent" records
  // there would empty it for the other suites. This suite works on its own copy instead.
  const sharedUrl = process.env.DATABASE_URL!;
  const copyFile = join(tmpdir(), `crm-e2e-delete-recent-${Date.now()}.db`);

  beforeAll(async () => {
    if (!/crm-e2e/.test(sharedUrl)) throw new Error('Refusing to run: DATABASE_URL is not a throwaway e2e database');
    const source = new PrismaClient({ datasources: { db: { url: sharedUrl } } });
    await source.$executeRawUnsafe(`VACUUM INTO '${copyFile.replace(/'/g, "''")}'`);
    await source.$disconnect();
    process.env.DATABASE_URL = `file:${copyFile.replace(/\\/g, '/')}`;
    ({ app, prisma } = await createTestApp());
    admin = await createTestUser(app, prisma, 'ADMIN');
    rep = await createTestUser(app, prisma, 'SALES_REP');
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    process.env.DATABASE_URL = sharedUrl;
    for (const f of [copyFile, `${copyFile}-journal`, `${copyFile}-wal`, `${copyFile}-shm`]) rmSync(f, { force: true });
  });

  it('refuses anyone who is not signed in or cannot manage users, and nonsense day counts', async () => {
    await http().get('/api/setup/test-data/recent?days=7').expect(401);
    await http().post('/api/setup/test-data/delete-recent').set(bearer(rep)).send({ days: 7 }).expect(403);
    for (const days of [0, -1, 2.5, 91, 'week']) {
      await http().post('/api/setup/test-data/delete-recent').set(bearer(admin)).send({ days }).expect(400);
    }
  });

  it('deletes records created in the period, keeps older ones and real users, and backs up first', async () => {
    // An older company, person and contact, made 30 days ago.
    const oldCo = await prisma.company.create({ data: { name: 'Old Co', createdAt: new Date(Date.now() - 30 * DAY) } });
    const oldPerson = await prisma.person.create({ data: { firstName: 'Olive', lastName: 'Old', companyId: oldCo.id, createdAt: new Date(Date.now() - 30 * DAY) } });
    // New records today, one of them an old person's deal.
    const newCo = (await http().post('/api/companies').set(bearer(admin)).send({ name: 'New Co' }).expect(201)).body;
    const newDeal = (await http().post('/api/deals').set(bearer(admin)).send({ title: 'New deal', amount: 1, companyId: oldCo.id, personId: oldPerson.id }).expect(201)).body;
    // An older contact on the new deal: it stays, but loses the deal link.
    const oldContact = await prisma.contact.create({
      data: { typeId: 'type-call', subject: 'Old call', personId: oldPerson.id, dealId: newDeal.id, createdAt: new Date(Date.now() - 30 * DAY) },
    });
    const spareTestUser = await createTestUser(app, prisma, 'SALES_REP');

    const preview = (await http().get('/api/setup/test-data/recent?days=7').set(bearer(admin)).expect(200)).body;
    expect(preview.counts.companies).toBeGreaterThanOrEqual(1);
    expect(preview.counts.deals).toBeGreaterThanOrEqual(1);
    expect(preview.counts.testUsers).toBeGreaterThanOrEqual(3);
    // The preview changes nothing.
    expect(await prisma.company.findUnique({ where: { id: newCo.id } })).not.toBeNull();

    const usersBefore = await prisma.user.findMany({ where: { NOT: { email: { endsWith: '@test.local' } } }, select: { id: true } });
    const res = (await http().post('/api/setup/test-data/delete-recent').set(bearer(admin)).send({ days: 7 }).expect(201)).body;
    expect(res.backup).toMatch(/^crm-manual-.*\.db$/);
    expect(res.deleted.companies).toBe(preview.counts.companies);
    expect(res.deleted.deals).toBe(preview.counts.deals);

    expect(await prisma.company.findUnique({ where: { id: newCo.id } })).toBeNull();
    expect(await prisma.deal.findUnique({ where: { id: newDeal.id } })).toBeNull();
    expect(await prisma.company.findUnique({ where: { id: oldCo.id } })).not.toBeNull();
    expect(await prisma.person.findUnique({ where: { id: oldPerson.id } })).not.toBeNull();
    const contactAfter = await prisma.contact.findUnique({ where: { id: oldContact.id } });
    expect(contactAfter).toMatchObject({ personId: oldPerson.id, dealId: null });

    // Test accounts made this week go, apart from the one doing it; real users all stay.
    expect(await prisma.user.findUnique({ where: { id: spareTestUser.id } })).toBeNull();
    expect(await prisma.user.findUnique({ where: { id: admin.id } })).not.toBeNull();
    expect(await prisma.user.count({ where: { id: { in: usersBefore.map((u) => u.id) } } })).toBe(usersBefore.length);

    // Nothing created this week is left.
    const since = { createdAt: { gte: new Date(res.since) } };
    expect(await prisma.company.count({ where: since })).toBe(0);
    expect(await prisma.person.count({ where: since })).toBe(0);
    expect(await prisma.contact.count({ where: since })).toBe(0);
    expect(await prisma.task.count({ where: since })).toBe(0);

    await prisma.contact.delete({ where: { id: oldContact.id } });
    await prisma.person.delete({ where: { id: oldPerson.id } });
    await prisma.company.delete({ where: { id: oldCo.id } });
  }, 120_000);
});
