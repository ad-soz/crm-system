import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BackupsService } from '../backups/backups.service';

const DAY = 24 * 60 * 60 * 1000;
/** Furthest back "Delete recent records" can reach. */
export const MAX_DAYS = 90;
/** Sign-in accounts made by the automated tests; real users are never deleted. */
const TEST_USER_DOMAIN = '@test.local';
/** Ids per query, to stay well inside SQLite's limit on query parameters. */
const CHUNK = 500;

const ENTITIES = ['Company', 'Person', 'Deal', 'Contact', 'Task'] as const;
type Entity = (typeof ENTITIES)[number];

const chunks = <T>(list: T[]): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(list.slice(i, i + CHUNK));
  return out;
};

/** Settings > Test data: delete every record created in the last few days, after a backup. */
@Injectable()
export class TestDataCleanupService {
  constructor(
    private prisma: PrismaService,
    @Optional() private backups?: BackupsService,
  ) {}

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
