import { buildTestData, seededRandom, TestDataInput } from './test-data';

let n = 0;
const input = (over: Partial<TestDataInput> = {}): TestDataInput => ({
  count: 1000,
  taskCount: 100,
  now: new Date('2026-12-20T12:00:00Z'),
  rand: seededRandom(42),
  newId: () => `id-${++n}`,
  userIds: ['u1', 'u2', 'u3'],
  industryIds: ['ind-a', 'ind-b'],
  stageIds: ['stage-lead', 'stage-won'],
  contactTypeIds: ['type-call', 'type-email'],
  statusIds: ['status-todo'],
  priorityIds: ['priority-high'],
  ...over,
});

describe('buildTestData', () => {
  const data = buildTestData(input());
  const personById = new Map(data.people.map((p) => [p.id, p]));
  const dealById = new Map(data.deals.map((d) => [d.id, d]));

  it('makes 1000 each of companies, people, deals and contacts, and the tasks asked for', () => {
    expect(data.companies).toHaveLength(1000);
    expect(data.people).toHaveLength(1000);
    expect(data.deals).toHaveLength(1000);
    expect(data.contacts).toHaveLength(1000);
    expect(data.tasks).toHaveLength(100);
  });

  it('gives every record its own id', () => {
    const all = [...data.companies, ...data.people, ...data.deals, ...data.contacts, ...data.tasks].map((r) => r.id);
    expect(new Set(all).size).toBe(all.length);
  });

  it("only links a deal's person who is at the deal's company", () => {
    for (const d of data.deals) {
      expect(d.companyId).toBeTruthy();
      if (d.personId) expect(personById.get(d.personId)!.companyId).toBe(d.companyId);
    }
  });

  it("only links a contact's person and deal when the person is at the deal's company", () => {
    for (const c of data.contacts) {
      expect(c.personId || c.dealId).toBeTruthy();
      if (c.personId && c.dealId) expect(personById.get(c.personId)!.companyId).toBe(dealById.get(c.dealId)!.companyId);
      // A contact's company is the deal's, or else the person's.
      const expected = c.dealId ? dealById.get(c.dealId)!.companyId : personById.get(c.personId!)!.companyId;
      expect(c.companyId).toBe(expected);
    }
  });

  it("only links a task's person who is at its deal's company", () => {
    for (const t of data.tasks) {
      if (t.personId) expect(personById.get(t.personId)!.companyId).toBe(dealById.get(t.dealId)!.companyId);
    }
  });

  it('uses only the users and list values it was given', () => {
    const users = new Set(['u1', 'u2', 'u3']);
    expect(data.people.every((p) => users.has(p.ownerId))).toBe(true);
    expect(data.deals.every((d) => users.has(d.ownerId) && ['stage-lead', 'stage-won'].includes(d.stageId))).toBe(true);
    expect(data.contacts.every((c) => users.has(c.userId) && ['type-call', 'type-email'].includes(c.typeId))).toBe(true);
    expect(data.companyIndustries.every((ci) => ['ind-a', 'ind-b'].includes(ci.industryId))).toBe(true);
  });

  it('spreads contacts over the past year, never in the future', () => {
    const now = new Date('2026-12-20T12:00:00Z').getTime();
    const ages = data.contacts.map((c) => (now - c.createdAt.getTime()) / 86_400_000);
    expect(Math.min(...ages)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...ages)).toBeLessThanOrEqual(366);
  });

  it('uses example.com addresses only, unique per company', () => {
    expect(data.companies.every((c) => c.email.endsWith('.example.com') && c.website.endsWith('.example.com'))).toBe(true);
    expect(new Set(data.companies.map((c) => c.email)).size).toBe(1000);
  });

  it('refuses to run with no users to own the records', () => {
    expect(() => buildTestData(input({ userIds: [] }))).toThrow(/user/);
  });
});
