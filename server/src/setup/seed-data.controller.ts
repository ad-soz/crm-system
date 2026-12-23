import { Controller, ForbiddenException, Post, Request, UseGuards } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { RequirePermissions } from '../permissions/require-permissions.decorator';
import { buildTestData } from './test-data';

/** How many companies, people, deals and contacts one click adds (each). */
export const TEST_DATA_COUNT = 1000;
/** Tasks added per click, linked to some of the new deals. */
export const TEST_DATA_TASKS = 100;
/** Rows per insert, to stay well inside SQLite's limit on query parameters. */
const CHUNK = 200;

@Controller('setup')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SeedDataController {
  constructor(private prisma: PrismaService) {}

  /**
   * POST /setup/seed-data (Settings > Test data). Signed-in users who can manage users only.
   *
   * Adds a new batch of realistic test records on every call: 1000 each of companies,
   * people, deals and contacts, plus some tasks. Owners are spread across the app's users.
   * Everything is saved in one transaction, so a failure leaves nothing half made.
   */
  @Post('seed-data')
  @RequirePermissions('users.manage')
  async seedData(@Request() req: any) {
    if (!req.user?.id) throw new ForbiddenException();
    try {
      await this.ensureReferenceData();

      const [users, industries, stages, types, statuses, priorities] = await Promise.all([
        this.prisma.user.findMany({ where: { NOT: { email: { endsWith: '@test.local' } } }, select: { id: true } }),
        this.prisma.industry.findMany({ where: { isActive: true }, select: { id: true } }),
        this.prisma.dealStage.findMany({ where: { isActive: true }, select: { id: true } }),
        this.prisma.contactType.findMany({ where: { isActive: true }, select: { id: true } }),
        this.prisma.taskStatus.findMany({ where: { isActive: true }, select: { id: true } }),
        this.prisma.taskPriority.findMany({ where: { isActive: true }, select: { id: true } }),
      ]);
      const ids = (rows: { id: string }[]) => rows.map((r) => r.id);
      const userIds = [...new Set([req.user.id as string, ...ids(users)])];

      const data = buildTestData({
        count: TEST_DATA_COUNT,
        taskCount: TEST_DATA_TASKS,
        now: new Date(),
        rand: Math.random,
        newId: randomUUID,
        userIds,
        industryIds: ids(industries),
        stageIds: ids(stages),
        contactTypeIds: ids(types),
        statusIds: ids(statuses),
        priorityIds: ids(priorities),
      });

      await this.prisma.$transaction(
        async (tx) => {
          const insert = async <T>(rows: T[], createMany: (args: { data: T[] }) => Promise<unknown>) => {
            for (let i = 0; i < rows.length; i += CHUNK) await createMany({ data: rows.slice(i, i + CHUNK) });
          };
          await insert(data.companies, (a) => tx.company.createMany(a));
          await insert(data.companyIndustries, (a) => tx.companyIndustry.createMany(a));
          await insert(data.people, (a) => tx.person.createMany(a));
          await insert(data.deals, (a) => tx.deal.createMany(a));
          await insert(data.contacts, (a) => tx.contact.createMany(a));
          await insert(data.tasks, (a) => tx.task.createMany(a));

          // Remember what was made, so "Clean up sample data" only ever removes these.
          const batchId = randomUUID();
          const mark = (entity: string, rows: { id: string }[]) => rows.map((r) => ({ entity, recordId: r.id, batchId }));
          await insert(
            [
              ...mark('Company', data.companies),
              ...mark('Person', data.people),
              ...mark('Deal', data.deals),
              ...mark('Contact', data.contacts),
              ...mark('Task', data.tasks),
            ],
            (a) => tx.testDataRecord.createMany(a),
          );
        },
        { timeout: 120_000, maxWait: 30_000 },
      );

      return {
        success: true,
        message: 'Test data created successfully',
        summary: {
          companies: data.companies.length,
          people: data.people.length,
          deals: data.deals.length,
          contacts: data.contacts.length,
          tasks: data.tasks.length,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
  private async ensureReferenceData() {
    // Create industries if they don't exist
    const industries = [
      { id: 'ind-technology', name: 'Technology', colour: 'info', sortOrder: 0 },
      { id: 'ind-saas', name: 'SaaS', colour: 'default', sortOrder: 1 },
      { id: 'ind-manufacturing', name: 'Manufacturing', colour: 'secondary', sortOrder: 2 },
      { id: 'ind-finance', name: 'Finance', colour: 'warning', sortOrder: 3 },
      { id: 'ind-energy', name: 'Energy', colour: 'success', sortOrder: 4 },
    ];

    for (const ind of industries) {
      await this.prisma.industry.upsert({
        where: { id: ind.id },
        update: {},
        create: ind,
      });
    }

    // Create deal stages if they don't exist
    const stages = [
      { id: 'stage-lead', name: 'Lead', colour: 'secondary', sortOrder: 0, isDefault: true, outcome: 'OPEN', winChance: 10 },
      { id: 'stage-qualified', name: 'Qualified', colour: 'info', sortOrder: 1, outcome: 'OPEN', winChance: 25 },
      { id: 'stage-proposal', name: 'Proposal', colour: 'warning', sortOrder: 2, outcome: 'OPEN', winChance: 50 },
      { id: 'stage-negotiation', name: 'Negotiation', colour: 'warning', sortOrder: 3, outcome: 'OPEN', winChance: 75 },
      { id: 'stage-won', name: 'Won', colour: 'success', sortOrder: 4, outcome: 'WON', winChance: 100 },
      { id: 'stage-lost', name: 'Lost', colour: 'destructive', sortOrder: 5, outcome: 'LOST', winChance: 0 },
    ];

    for (const stage of stages) {
      await this.prisma.dealStage.upsert({
        where: { id: stage.id },
        update: {},
        create: stage,
      });
    }

    // Create contact types if they don't exist
    const contactTypes = [
      { id: 'type-email', name: 'Email', colour: 'info', sortOrder: 0, icon: 'mail' },
      { id: 'type-call', name: 'Call', colour: 'success', sortOrder: 1, isDefault: true, icon: 'phone' },
      { id: 'type-meeting', name: 'Meeting', colour: 'default', sortOrder: 2, icon: 'users' },
      { id: 'type-note', name: 'Note', colour: 'warning', sortOrder: 3, icon: 'file-text' },
    ];

    for (const type of contactTypes) {
      await this.prisma.contactType.upsert({
        where: { id: type.id },
        update: {},
        create: type,
      });
    }

    // Create task statuses if they don't exist
    const statuses = [
      { id: 'status-todo', name: 'To Do', colour: 'secondary', sortOrder: 0, isDefault: true, isDone: false },
      { id: 'status-in-progress', name: 'In Progress', colour: 'warning', sortOrder: 1, isDone: false },
      { id: 'status-done', name: 'Done', colour: 'success', sortOrder: 2, isDone: true },
    ];

    for (const status of statuses) {
      await this.prisma.taskStatus.upsert({
        where: { id: status.id },
        update: {},
        create: status,
      });
    }

    // Create task priorities if they don't exist
    const priorities = [
      { id: 'priority-low', name: 'Low', colour: 'secondary', sortOrder: 0 },
      { id: 'priority-medium', name: 'Medium', colour: 'info', sortOrder: 1, isDefault: true },
      { id: 'priority-high', name: 'High', colour: 'destructive', sortOrder: 2 },
    ];

    for (const priority of priorities) {
      await this.prisma.taskPriority.upsert({
        where: { id: priority.id },
        update: {},
        create: priority,
      });
    }
  }
}
