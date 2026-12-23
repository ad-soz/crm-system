import { buildTestData, seededRandom } from './test-data';
import { planKeep, toRemove, TrackedRows } from './test-data-cleanup';

let n = 0;
const data = buildTestData({
  count: 1000,
  taskCount: 100,
  now: new Date('2026-12-20T12:00:00Z'),
  rand: seededRandom(7),
  newId: () => `id-${++n}`,
  userIds: ['u1'],
  industryIds: ['ind-a'],
  stageIds: ['stage-lead'],
  contactTypeIds: ['type-call'],
  statusIds: ['status-todo'],
  priorityIds: ['priority-high'],
});
const rows: TrackedRows = {
  companies: data.companies,
  people: data.people,
  deals: data.deals,
  contacts: data.contacts,
  tasks: data.tasks,
};

describe('planKeep', () => {
  it('keeps the number of companies asked for, and about that many of everything else', () => {
    const plan = planKeep(rows, 50, seededRandom(1));
    expect(plan.companies.size).toBe(50);
    // Each kind was made 1000 at a time over 1000 companies, so each lands near 50 on average.
    for (const kept of [plan.people.size, plan.deals.size, plan.contacts.size]) {
      expect(kept).toBeGreaterThan(20);
      expect(kept).toBeLessThan(90);
    }
  });

  it('keeps every record about a kept company, so what stays still fits together', () => {
    const plan = planKeep(rows, 50, seededRandom(2));
    const person = new Map(data.people.map((p) => [p.id, p]));
    const deal = new Map(data.deals.map((d) => [d.id, d]));
    for (const d of data.deals.filter((d) => plan.deals.has(d.id))) {
      expect(plan.companies.has(d.companyId)).toBe(true);
      if (d.personId) expect(plan.people.has(d.personId)).toBe(true);
    }
    for (const c of data.contacts.filter((c) => plan.contacts.has(c.id))) {
      if (c.dealId) expect(plan.deals.has(c.dealId)).toBe(true);
      if (c.personId) expect(plan.people.has(c.personId)).toBe(true);
    }
    for (const t of data.tasks.filter((t) => plan.tasks.has(t.id))) {
      expect(plan.deals.has(t.dealId)).toBe(true);
      if (t.personId) expect(person.get(t.personId)!.companyId).toBe(deal.get(t.dealId)!.companyId);
    }
    // And nobody kept is at a company that goes.
    for (const p of data.people.filter((p) => plan.people.has(p.id))) expect(plan.companies.has(p.companyId!)).toBe(true);
  });

  it('keeps everything when asked to keep as many as there are', () => {
    const plan = planKeep(rows, 5000, seededRandom(3));
    expect(plan.companies.size).toBe(1000);
    expect(toRemove(rows.companies, plan.companies)).toHaveLength(0);
    expect(toRemove(rows.deals, plan.deals)).toHaveLength(0);
  });

  it('keeps nothing when asked to keep none', () => {
    const plan = planKeep(rows, 0, seededRandom(4));
    expect([plan.companies, plan.people, plan.deals, plan.contacts, plan.tasks].map((s) => s.size)).toEqual([0, 0, 0, 0, 0]);
  });

  it('picks different companies on different runs, and the same on a repeated run', () => {
    const a = [...planKeep(rows, 50, seededRandom(10)).companies];
    const b = [...planKeep(rows, 50, seededRandom(11)).companies];
    const again = [...planKeep(rows, 50, seededRandom(10)).companies];
    expect(a).not.toEqual(b);
    expect(a).toEqual(again);
  });

  it('keeps companies that real records belong to, in addition to the number asked for', () => {
    const pinned = new Set([data.companies[3].id, data.companies[900].id]);
    const plan = planKeep(rows, 50, seededRandom(6), pinned);
    expect(plan.companies.size).toBe(52);
    for (const id of pinned) expect(plan.companies.has(id)).toBe(true);
    // Running it again over what is left removes nothing more.
    const left: TrackedRows = {
      companies: rows.companies.filter((c) => plan.companies.has(c.id)),
      people: rows.people.filter((p) => plan.people.has(p.id)),
      deals: rows.deals.filter((d) => plan.deals.has(d.id)),
      contacts: rows.contacts.filter((c) => plan.contacts.has(c.id)),
      tasks: rows.tasks.filter((t) => plan.tasks.has(t.id)),
    };
    const again = planKeep(left, 50, seededRandom(99), pinned);
    expect(toRemove(left.companies, again.companies)).toHaveLength(0);
    expect(toRemove(left.deals, again.deals)).toHaveLength(0);
    expect(toRemove(left.contacts, again.contacts)).toHaveLength(0);
  });

  it('lists what to remove: everything not kept', () => {
    const plan = planKeep(rows, 50, seededRandom(5));
    expect(toRemove(rows.companies, plan.companies)).toHaveLength(950);
  });
});
