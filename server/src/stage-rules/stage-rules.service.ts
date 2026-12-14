import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  STAGE_RULES_KEY,
  StageRule,
  missingStageIds,
  parseStageRules,
  validateStageRules,
} from './stage-rules';

@Injectable()
export class StageRulesService {
  constructor(private prisma: PrismaService) {}

  async get(): Promise<StageRule[]> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: STAGE_RULES_KEY } });
    return parseStageRules(row?.value);
  }

  async set(rules: StageRule[]): Promise<StageRule[]> {
    const stages = await this.prisma.dealStage.findMany({ select: { id: true, name: true, isDefault: true } });
    const tidy = rules
      .map((r) => ({ stageId: r.stageId, requiresStageIds: [...new Set(r.requiresStageIds)] }))
      // A rule with no requirements says nothing, so it is not kept.
      .filter((r) => r.requiresStageIds.length > 0);
    const problem = validateStageRules(tidy, stages);
    if (problem) throw new BadRequestException(problem);
    const value = JSON.stringify(tidy);
    await this.prisma.appSetting.upsert({
      where: { key: STAGE_RULES_KEY },
      create: { key: STAGE_RULES_KEY, value },
      update: { value },
    });
    return tidy;
  }

  /**
   * Refuse a move (or a new deal) into `targetStageId` when the rules say the
   * deal has not been through the stages it needs. `dealId` is omitted for a
   * new deal, which has only been in the stage it starts in.
   */
  async assertAllowed(opts: { targetStageId: string; currentStageId?: string; dealId?: string }): Promise<void> {
    const rules = await this.get();
    if (!rules.some((r) => r.stageId === opts.targetStageId)) return;

    const visited = new Set<string>();
    if (opts.currentStageId) visited.add(opts.currentStageId);
    if (opts.dealId) {
      // A deal created in a stage has no move into it, but the first move out of it names it.
      const changes = await this.prisma.dealStageChange.findMany({
        where: { dealId: opts.dealId },
        select: { fromStageId: true, toStageId: true },
      });
      for (const c of changes) {
        visited.add(c.fromStageId);
        visited.add(c.toStageId);
      }
    }

    const stages = await this.prisma.dealStage.findMany({ select: { id: true, name: true } });
    const names = new Map(stages.map((s) => [s.id, s.name]));
    const missing = missingStageIds(rules, opts.targetStageId, visited, new Set(names.keys()));
    if (missing.length === 0) return;

    const target = names.get(opts.targetStageId) ?? 'that stage';
    const list = missing.map((id) => `"${names.get(id)}"`).join(', ');
    throw new BadRequestException(
      opts.dealId
        ? `This deal can't move to "${target}" until it has been through ${list}. Move it there first.`
        : `A new deal can't start in "${target}" because it must first go through ${list}.`,
    );
  }
}
