import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createTestUser, bearer, deleteTestUsers, TestUser } from './helpers';

describe('Settings > Test data (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: TestUser;
  let rep: TestUser;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = await createTestUser(app, prisma, 'ADMIN');
    rep = await createTestUser(app, prisma, 'SALES_REP');
  });

  // When the batch was made, so it can be removed again and other suites see the usual data.
  let startedAt: Date;

  afterAll(async () => {
    if (startedAt) {
      const since = { createdAt: { gte: startedAt } };
      const ids = async (rows: Promise<{ id: string }[]>) => (await rows).map((r) => r.id);
      const people = await ids(prisma.person.findMany({ where: since, select: { id: true } }));
      const deals = await ids(prisma.deal.findMany({ where: since, select: { id: true } }));
      await prisma.task.deleteMany({ where: { dealId: { in: deals } } });
      // Contacts are dated over the past year, so find them by what they are about.
      await prisma.contact.deleteMany({ where: { OR: [{ dealId: { in: deals } }, { personId: { in: people } }] } });
      await prisma.deal.deleteMany({ where: { id: { in: deals } } });
      await prisma.person.deleteMany({ where: { id: { in: people } } });
      await prisma.company.deleteMany({ where: since });
      await prisma.testDataRecord.deleteMany({ where: since });
    }
    await deleteTestUsers(prisma, [admin, rep]);
    await app.close();
  }, 120_000);

  it('refuses anyone who is not signed in', async () => {
    await http().post('/api/setup/seed-data').expect(401);
  });

  it('no longer offers the open "create demo users" or "emergency password reset" endpoints', async () => {
    await http().post('/api/setup/create-users').expect(404);
    await http()
      .post('/api/auth/password-reset/emergency')
      .send({ email: admin.email, newPassword: 'Taken-over-123!' })
      .expect(404);
    // The admin's own password still works.
    await http().post('/api/auth/login').send({ email: admin.email, password: admin.password }).expect(201);
  });

  it('refuses a signed-in user who cannot manage users', async () => {
    await http().post('/api/setup/seed-data').set(bearer(rep)).expect(403);
  });

  it('adds at least 1000 each of companies, people, deals and contacts, all following the linking rules', async () => {
    const count = async () => ({
      companies: await prisma.company.count(),
      people: await prisma.person.count(),
      deals: await prisma.deal.count(),
      contacts: await prisma.contact.count(),
    });
    const before = await count();
    startedAt = new Date();

    const res = await http().post('/api/setup/seed-data').set(bearer(admin)).expect(201);
    expect(res.body).toMatchObject({ success: true, summary: { companies: 1000, people: 1000, deals: 1000, contacts: 1000, tasks: 100 } });

    const after = await count();
    expect(after.companies - before.companies).toBe(1000);
    expect(after.people - before.people).toBe(1000);
    expect(after.deals - before.deals).toBe(1000);
    expect(after.contacts - before.contacts).toBe(1000);

    // No deal's person is at another company.
    const [row] = await prisma.$queryRaw<{ n: bigint }[]>`
      SELECT COUNT(*) AS n FROM deals d JOIN people p ON p.id = d.person_id
      WHERE d.company_id IS NOT p.company_id`;
    expect(Number(row.n)).toBe(0);
  }, 120_000);
});
