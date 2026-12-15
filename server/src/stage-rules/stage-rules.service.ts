import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  STAGE_RULES_KEY,
  StageRule,
  missingStageIds,
  parseStageRules,
  validateStageRules,
} from './stage-rules';

/** What the rules need to know about one deal: the stages it has been in, and the stage names for messages. */
interface MoveContext {
  rules: StageRule[];
  names: Map<string, string>;
  visited: Set<string>;
}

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
    const ctx = await this.context(rules, opts.currentStageId, opts.dealId);
    const reason = this.explain(ctx, opts.targetStageId, !!opts.dealId);
    if (reason) throw new BadRequestException(reason);
  }

  /**
   * Every stage this deal may not move to right now, with the reason, keyed by
   * stage id. Stages that are allowed are left out. The deal screens use this
   * to refuse a move as soon as it is tried, before asking for a comment.
   */
  async blockedMoves(dealId: string, currentStageId: string): Promise<Record<string, string>> {
    const rules = await this.get();
    if (rules.length === 0) return {};
    const ctx = await this.context(rules, currentStageId, dealId);
    const blocked: Record<string, string> = {};
    for (const rule of rules) {
      if (rule.stageId === currentStageId) continue;
      const reason = this.explain(ctx, rule.stageId, true);
      if (reason) blocked[rule.stageId] = reason;
    }
    return blocked;
  }

  private async context(rules: StageRule[], currentStageId?: string, dealId?: string): Promise<MoveContext> {
    const visited = new Set<string>();
    if (currentStageId) visited.add(currentStageId);
    if (dealId) {
      // A deal created in a stage has no move into it, but the first move out of it names it.
      const changes = await this.prisma.dealStageChange.findMany({
        where: { dealId },
        select: { fromStageId: true, toStageId: true },
      });
      for (const c of changes) {
        visited.add(c.fromStageId);
        visited.add(c.toStageId);
      }
    }
    const stages = await this.prisma.dealStage.findMany({ select: { id: true, name: true } });
    return { rules, names: new Map(stages.map((s) => [s.id, s.name])), visited };
  }

  /** The message to show when the deal may not go to `targetId`, or null when it may. */
  private explain(ctx: MoveContext, targetId: string, existingDeal: boolean): string | null {
    const missing = missingStageIds(ctx.rules, targetId, ctx.visited, new Set(ctx.names.keys()));
    if (missing.length === 0) return null;
    const target = ctx.names.get(targetId) ?? 'that stage';
    const list = missing.map((id) => `"${ctx.names.get(id)}"`).join(', ');
    return existingDeal
      ? `This deal can't move to "${target}" until it has been through ${list}. Move it there first.`
      : `A new deal can't start in "${target}" because it must first go through ${list}.`;
  }
}
