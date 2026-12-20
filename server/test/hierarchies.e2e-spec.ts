import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { createTestApp, createTestUser, bearer, deleteTestUsers, TestUser } from './helpers';

describe('Hierarchies (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: TestUser;
  let rep: TestUser;
  let companyId: string;
  let annId: string;
  let bobId: string;
  const hierarchyIds: string[] = [];
  const http = () => request(app.getHttpServer());
  const as = (who: TestUser) => ({
    get: (url: string) => http().get(url).set(bearer(who)),
    post: (url: string, body: object = {}) => http().post(url).set(bearer(who)).send(body),
    patch: (url: string, body: object) => http().patch(url).set(bearer(who)).send(body),
    delete: (url: string) => http().delete(url).set(bearer(who)),
  });

  beforeAll(async () => {
    ({ app, prisma } = await createTestApp());
    admin = await createTestUser(app, prisma, 'ADMIN');
    rep = await createTestUser(app, prisma, 'SALES_REP');
    companyId = (await as(admin).post('/api/companies', { name: 'Hier Co' }).expect(201)).body.id;
    annId = (await as(admin).post('/api/people', { firstName: 'Ann', lastName: 'Hier', companyId }).expect(201)).body.id;
    bobId = (await as(admin).post('/api/people', { firstName: 'Bob', lastName: 'Hier' }).expect(201)).body.id;
  });

  afterAll(async () => {
    await prisma.hierarchy.deleteMany({ where: { id: { in: hierarchyIds } } });
    await prisma.hierarchySubtype.deleteMany({ where: { name: 'E2E Project' } });
    await prisma.person.deleteMany({ where: { id: { in: [annId, bobId] } } });
    await prisma.company.deleteMany({ where: { id: companyId } });
    await deleteTestUsers(prisma, [admin, rep]);
    await app.close();
  });

  it('lists Finance, Line and Project as hierarchy types, and ABS as a Project sub-type', async () => {
    const types = (await as(admin).get('/api/reference/hierarchy-types').expect(200)).body.values.map((v: any) => v.name);
    expect(types).toEqual(expect.arrayContaining(['Finance', 'Line', 'Project']));
    const subtypes = (await as(admin).get('/api/reference/hierarchy-subtypes').expect(200)).body.values;
    expect(subtypes.find((s: any) => s.name === 'ABS')).toMatchObject({ hierarchyTypeId: 'htype-project' });
  });

  it('adds a sub-type only with a type, through the reference data screen', async () => {
    await as(admin).post('/api/reference/hierarchy-subtypes', { name: 'E2E Project' }).expect(400);
    const made = await as(admin).post('/api/reference/hierarchy-subtypes', { name: 'E2E Project', hierarchyTypeId: 'htype-project' }).expect(201);
    expect(made.body.hierarchyTypeId).toBe('htype-project');
  });

  it('lets an admin define, rename, retire and restore a hierarchy', async () => {
    const made = await as(admin).post('/api/hierarchies', { name: 'ABS delivery', typeId: 'htype-project', subtypeId: 'hsub-abs' }).expect(201);
    hierarchyIds.push(made.body.id);
    expect(made.body).toMatchObject({ name: 'ABS delivery', isActive: true, type: { name: 'Project' }, subtype: { name: 'ABS' } });

    await as(admin).patch(`/api/hierarchies/${made.body.id}`, { name: 'ABS programme' }).expect(200);
    await as(admin).patch(`/api/hierarchies/${made.body.id}`, { isActive: false }).expect(200);
    const listed = (await as(admin).get('/api/hierarchies?typeId=htype-project').expect(200)).body;
    expect(listed.find((h: any) => h.id === made.body.id)).toMatchObject({ name: 'ABS programme', isActive: false });
    const activeOnly = (await as(admin).get('/api/hierarchies?includeRetired=false').expect(200)).body;
    expect(activeOnly.some((h: any) => h.id === made.body.id)).toBe(false);
    await as(admin).patch(`/api/hierarchies/${made.body.id}`, { isActive: true }).expect(200);
  });

  it('places firms and people, a person in more than one hierarchy, and keeps the structure sound', async () => {
    const line = (await as(admin).post('/api/hierarchies', { name: 'Hier Co line', typeId: 'htype-line' }).expect(201)).body;
    const finance = (await as(admin).post('/api/hierarchies', { name: 'Hier Co finance', typeId: 'htype-finance' }).expect(201)).body;
    hierarchyIds.push(line.id, finance.id);

    const firm = (await as(admin).post(`/api/hierarchies/${line.id}/members`, { companyId }).expect(201)).body;
    const ann = (await as(admin).post(`/api/hierarchies/${line.id}/members`, { personId: annId, parentId: firm.id }).expect(201)).body;
    const bob = (await as(admin).post(`/api/hierarchies/${line.id}/members`, { personId: bobId, parentId: ann.id }).expect(201)).body;
    // Ann is in a second hierarchy too.
    await as(admin).post(`/api/hierarchies/${finance.id}/members`, { personId: annId }).expect(201);
    // But only once in each.
    await as(admin).post(`/api/hierarchies/${line.id}/members`, { personId: annId }).expect(400);

    // No loops: the firm cannot go under Bob, who is below it.
    await as(admin).patch(`/api/hierarchies/${line.id}/members/${firm.id}`, { parentId: bob.id }).expect(400);

    // Removing Ann moves Bob up under the firm.
    await as(admin).delete(`/api/hierarchies/${line.id}/members/${ann.id}`).expect(200);
    const after = (await as(admin).get(`/api/hierarchies/${line.id}`).expect(200)).body;
    expect(after.members.find((m: any) => m.id === bob.id).parentId).toBe(firm.id);
    expect(after.members.find((m: any) => m.id === firm.id).company).toMatchObject({ name: 'Hier Co' });

    const financeAfter = (await as(admin).get(`/api/hierarchies/${finance.id}`).expect(200)).body;
    expect(financeAfter.members.map((m: any) => m.personId)).toEqual([annId]);
  });

  it('lets people who can view hierarchies see them, but not change them', async () => {
    const profile = await as(admin).post('/api/role-profiles', { name: `Hierarchy viewer ${Date.now()}`, permissions: ['hierarchies.view'] }).expect(201);
    const viewer = await createTestUser(app, prisma, profile.body.id);
    try {
      await as(viewer).get('/api/hierarchies').expect(200);
      await as(viewer).post('/api/hierarchies', { name: 'Viewer made', typeId: 'htype-line' }).expect(403);
    } finally {
      await deleteTestUsers(prisma, [viewer]);
      await prisma.roleProfile.delete({ where: { id: profile.body.id } });
    }
    // Without the permission, nothing is shown; without signing in, nothing at all.
    await as(rep).get('/api/hierarchies').expect(403);
    await http().get('/api/hierarchies').expect(401);
  });
});
