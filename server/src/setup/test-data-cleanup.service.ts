import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BackupsService } from '../backups/backups.service';
import { planKeep, toRemove } from './test-data-cleanup';

const DAY = 24 * 60 * 60 * 1000;
/** Furthest back "Delete recent records" can reach. */
export const MAX_DAYS = 90;
/** Sign-in accounts made by the automated tests; real users are never deleted. */
const TEST_USER_DOMAIN = '@test.local';

export const TEST_DATA_KEEP_KEY = 'test_data_keep';
export const DEFAULT_KEEP = 50;
export const MAX_KEEP = 10_000;
/** Ids per query, to stay well inside SQLite's limit on query parameters. */
const CHUNK = 500;

const ENTITIES = ['Company', 'Person', 'Deal', 'Contact', 'Task'] as const;
type Entity = (typeof ENTITIES)[number];

export interface CleanupSummary {
  /** Sample records removed. */
  removed: Record<Entity, number>;
  /** Sample records still there. */
  kept: Record<Entity, number>;
  /** Sample records left in place because real records refer to them. */
  protectedCount: number;
}

const chunks = <T>(list: T[]): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK));
  return out;
};

/**
 * Cleaning up sample data. Only records that "Create sample data" made (listed in
 * test_data_records) are ever touched. About `keep` of each kind stay, and the rest are
 * deleted. A sample record that a real record refers to is left in place.
 */
@Injectable()
export class TestDataCleanupService {
  constructor(
    private prisma: PrismaService,
    @Optional() private backups?: BackupsService,
  ) {}

  async getKeep(): Promise<number> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: TEST_DATA_KEEP_KEY } });
    const n = Number(row?.value);
    return Number.isInteger(n) && n >= 0 && n <= MAX_KEEP ? n : DEFAULT_KEEP;
  }

  async setKeep(keep: number): Promise<number> {
    this.checkKeep(keep);
    const value = String(keep);
    await this.prisma.appSetting.upsert({
      where: { key: TEST_DATA_KEEP_KEY },
      create: { key: TEST_DATA_KEEP_KEY, value },
      update: { value },
    });
    return keep;
  }

  /** The current setting, and how much sample data there is to clean up. */
  async status() {
    const grouped = await this.prisma.testDataRecord.groupBy({ by: ['entity'], _count: { _all: true } });
    const count = (e: Entity) => grouped.find((g) => g.entity === e)?._count._all ?? 0;
    return {
      keep: await this.getKeep(),
      defaultKeep: DEFAULT_KEEP,
      maxKeep: MAX_KEEP,
      tracked: { companies: count('Company'), people: count('Person'), deals: count('Deal'), contacts: count('Contact'), tasks: count('Task') },
    };
  }

  async cleanup(keepOverride?: number, rand: () => number = Math.random): Promise<CleanupSummary> {
    const keep = keepOverride ?? (await this.getKeep());
    this.checkKeep(keep);

    const tracked = await this.trackedIds();
    const rows = await this.loadRows(tracked);
    const plan = planKeep(rows, keep, rand, await this.pinnedCompanies(tracked, rows));

    const removed = { Company: 0, Person: 0, Deal: 0, Contact: 0, Task: 0 } as Record<Entity, number>;
    let protectedCount = 0;

    await this.prisma.$transaction(
      async (tx) => {
        // Children first. A record that real data still refers to is left alone, and so
        // is anything it refers to (its parents are only removed once nothing refers to them).
        const tasks = toRemove(rows.tasks, plan.tasks);
        for (const ids of chunks(tasks)) removed.Task += (await tx.task.deleteMany({ where: { id: { in: ids } } })).count;

        const contacts = toRemove(rows.contacts, plan.contacts);
        for (const ids of chunks(contacts)) removed.Contact += (await tx.contact.deleteMany({ where: { id: { in: ids } } })).count;

        for (const ids of chunks(toRemove(rows.deals, plan.deals))) {
          const used = new Set<string>();
          (await tx.contact.findMany({ where: { dealId: { in: ids } }, select: { dealId: true } })).forEach((r) => r.dealId && used.add(r.dealId));
          (await tx.task.findMany({ where: { dealId: { in: ids } }, select: { dealId: true } })).forEach((r) => r.dealId && used.add(r.dealId));
          protectedCount += used.size;
          const free = ids.filter((id) => !used.has(id));
          removed.Deal += (await tx.deal.deleteMany({ where: { id: { in: free } } })).count;
        }

        for (const ids of chunks(toRemove(rows.people, plan.people))) {
          const used = new Set<string>();
          (await tx.deal.findMany({ where: { personId: { in: ids } }, select: { personId: true } })).forEach((r) => r.personId && used.add(r.personId));
          (await tx.contact.findMany({ where: { personId: { in: ids } }, select: { personId: true } })).forEach((r) => r.personId && used.add(r.personId));
          (await tx.task.findMany({ where: { personId: { in: ids } }, select: { personId: true } })).forEach((r) => r.personId && used.add(r.personId));
          protectedCount += used.size;
          const free = ids.filter((id) => !used.has(id));
          removed.Person += (await tx.person.deleteMany({ where: { id: { in: free } } })).count;
        }

        for (const ids of chunks(toRemove(rows.companies, plan.companies))) {
          const used = new Set<string>();
          (await tx.person.findMany({ where: { companyId: { in: ids } }, select: { companyId: true } })).forEach((r) => r.companyId && used.add(r.companyId));
          (await tx.deal.findMany({ where: { companyId: { in: ids } }, select: { companyId: true } })).forEach((r) => r.companyId && used.add(r.companyId));
          (await tx.contact.findMany({ where: { companyId: { in: ids } }, select: { companyId: true } })).forEach((r) => r.companyId && used.add(r.companyId));
          protectedCount += used.size;
          const free = ids.filter((id) => !used.has(id));
          removed.Company += (await tx.company.deleteMany({ where: { id: { in: free } } })).count;
        }

        // Forget records that no longer exist (deleted here, or earlier by hand).
        await this.pruneTracking(tx);
      },
      { timeout: 120_000, maxWait: 30_000 },
    );

    const after = await this.status();
    return {
      removed,
      kept: { Company: after.tracked.companies, Person: after.tracked.people, Deal: after.tracked.deals, Contact: after.tracked.contacts, Task: after.tracked.tasks },
      protectedCount,
    };
  }

  /** What "Delete recent records" would remove, without changing anything. */
  async previewRecent(days: number, now: Date = new Date()) {
    this.checkDays(days);
    const since = new Date(now.getTime() - days * DAY);
    const created = { createdAt: { gte: since } };
    const [companies, people, deals, contacts, tasks, testUsers] = await Promise.all([
      this.prisma.company.count({ where: created }),
      this.prisma.person.count({ where: created }),
      this.prisma.deal.count({ where: created }),
      this.prisma.contact.count({ where: created }),
      this.prisma.task.count({ where: created }),
      this.prisma.user.count({ where: { ...created, email: { endsWith: TEST_USER_DOMAIN } } }),
    ]);
    return { days, since: since.toISOString(), counts: { companies, people, deals, contacts, tasks, testUsers } };
  }

  /**
   * Delete every company, person, deal, contact and task created in the last `days` days,
   * and the test sign-in accounts (@test.local) made in that time. Real users, reference
   * lists, hierarchies and settings are kept. A backup is made first, so it can be undone.
   * Older records that pointed at a deleted one keep everything else and lose that link.
   * Everything is deleted together or not at all.
   */
  async deleteRecent(days: number, actingUserId: string, now: Date = new Date()) {
    const preview = await this.previewRecent(days, now);
    const backup = this.backups ? await this.backups.create('manual') : null;
    const created = { createdAt: { gte: new Date(preview.since) } };

    const deleted = await this.prisma.$transaction(
      async (tx) => {
        // Children first, so nothing is left pointing at a record that is about to go.
        const tasks = (await tx.task.deleteMany({ where: created })).count;
        const contacts = (await tx.contact.deleteMany({ where: created })).count;
        const deals = (await tx.deal.deleteMany({ where: created })).count;
        const people = (await tx.person.deleteMany({ where: created })).count;
        const companies = (await tx.company.deleteMany({ where: created })).count;
        const testUsers = (
          await tx.user.deleteMany({ where: { ...created, email: { endsWith: TEST_USER_DOMAIN }, NOT: { id: actingUserId } } })
        ).count;
        await this.pruneTracking(tx);
        return { companies, people, deals, contacts, tasks, testUsers };
      },
      { timeout: 120_000, maxWait: 30_000 },
    );
    return { since: preview.since, deleted, backup: backup?.name ?? null };
  }

  private checkDays(days: number) {
    if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
      throw new BadRequestException(`Enter a whole number of days from 1 to ${MAX_DAYS}`);
    }
  }

  private checkKeep(keep: number) {
    if (!Number.isInteger(keep) || keep < 0 || keep > MAX_KEEP) {
      throw new BadRequestException(`Enter a whole number from 0 to ${MAX_KEEP.toLocaleString('en-US')}`);
    }
  }

  private async trackedIds(): Promise<Record<Entity, string[]>> {
    const all = await this.prisma.testDataRecord.findMany({ select: { entity: true, recordId: true } });
    const out = { Company: [], Person: [], Deal: [], Contact: [], Task: [] } as Record<Entity, string[]>;
    for (const r of all) if ((ENTITIES as readonly string[]).includes(r.entity)) out[r.entity as Entity].push(r.recordId);
    return out;
  }

  private async loadRows(t: Record<Entity, string[]>) {
    const load = async <R>(ids: string[], read: (chunk: string[]) => Promise<R[]>): Promise<R[]> =>
      (await Promise.all(chunks(ids).map(read))).flat();
    return {
      companies: await load(t.Company, (c) => this.prisma.company.findMany({ where: { id: { in: c } }, select: { id: true } })),
      people: await load(t.Person, (c) => this.prisma.person.findMany({ where: { id: { in: c } }, select: { id: true, companyId: true } })),
      deals: await load(t.Deal, (c) => this.prisma.deal.findMany({ where: { id: { in: c } }, select: { id: true, companyId: true } })),
      contacts: await load(t.Contact, (c) => this.prisma.contact.findMany({ where: { id: { in: c } }, select: { id: true, dealId: true, personId: true } })),
      tasks: await load(t.Task, (c) => this.prisma.task.findMany({ where: { id: { in: c } }, select: { id: true, dealId: true } })),
    };
  }

  /** Sample companies that real (not sample) people, deals or contacts belong to. */
  private async pinnedCompanies(t: Record<Entity, string[]>, rows: { companies: { id: string }[] }): Promise<Set<string>> {
    const sample = {
      people: new Set(t.Person),
      deals: new Set(t.Deal),
      contacts: new Set(t.Contact),
    };
    const pinned = new Set<string>();
    for (const ids of chunks(rows.companies.map((c) => c.id))) {
      const [people, deals, contacts] = await Promise.all([
        this.prisma.person.findMany({ where: { companyId: { in: ids } }, select: { id: true, companyId: true } }),
        this.prisma.deal.findMany({ where: { companyId: { in: ids } }, select: { id: true, companyId: true } }),
        this.prisma.contact.findMany({ where: { companyId: { in: ids } }, select: { id: true, companyId: true } }),
      ]);
      for (const p of people) if (p.companyId && !sample.people.has(p.id)) pinned.add(p.companyId);
      for (const d of deals) if (d.companyId && !sample.deals.has(d.id)) pinned.add(d.companyId);
      for (const c of contacts) if (c.companyId && !sample.contacts.has(c.id)) pinned.add(c.companyId);
    }
    return pinned;
  }

  private async pruneTracking(tx: any) {
    const models: Record<Entity, any> = { Company: tx.company, Person: tx.person, Deal: tx.deal, Contact: tx.contact, Task: tx.task };
    for (const entity of ENTITIES) {
      const tracked: { recordId: string }[] = await tx.testDataRecord.findMany({ where: { entity }, select: { recordId: true } });
      for (const ids of chunks(tracked.map((r) => r.recordId))) {
        const present = new Set<string>((await models[entity].findMany({ where: { id: { in: ids } }, select: { id: true } })).map((r: { id: string }) => r.id));
        const gone = ids.filter((id) => !present.has(id));
        if (gone.length) await tx.testDataRecord.deleteMany({ where: { entity, recordId: { in: gone } } });
      }
    }
  }
}
