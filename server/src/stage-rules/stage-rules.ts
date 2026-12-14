// Rules about which stages a deal must have been through before it can move to
// another stage. Pure functions only, so they are easy to test; the service
// loads and saves them.

/** Moving a deal to `stageId` needs it to have already been in every stage in `requiresStageIds`. */
export interface StageRule {
  stageId: string;
  requiresStageIds: string[];
}

/** AppSetting key that holds the rules as JSON. */
export const STAGE_RULES_KEY = 'deal_stage_rules';

/**
 * Used until an administrator saves their own: a deal cannot be won without
 * having been at the Proposal stage. Losing a deal has no rule, so it can
 * happen from any stage.
 */
export const DEFAULT_STAGE_RULES: StageRule[] = [{ stageId: 'stage-won', requiresStageIds: ['stage-proposal'] }];

function clean(input: unknown): StageRule[] | null {
  if (!Array.isArray(input)) return null;
  const rules: StageRule[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object' || typeof (item as any).stageId !== 'string') return null;
    const req = (item as any).requiresStageIds;
    if (!Array.isArray(req) || req.some((r) => typeof r !== 'string')) return null;
    rules.push({ stageId: (item as any).stageId, requiresStageIds: [...new Set<string>(req)] });
  }
  return rules;
}

/** Read stored rules. Missing means "use the defaults"; unreadable also falls back to them (the stricter choice). */
export function parseStageRules(raw: string | null | undefined): StageRule[] {
  if (raw === null || raw === undefined) return DEFAULT_STAGE_RULES.map((r) => ({ ...r, requiresStageIds: [...r.requiresStageIds] }));
  try {
    return clean(JSON.parse(raw)) ?? DEFAULT_STAGE_RULES.map((r) => ({ ...r, requiresStageIds: [...r.requiresStageIds] }));
  } catch {
    return DEFAULT_STAGE_RULES.map((r) => ({ ...r, requiresStageIds: [...r.requiresStageIds] }));
  }
}

/**
 * Check a set of rules before saving. Returns a message for the first problem,
 * or null when the rules are fine.
 */
export function validateStageRules(
  rules: StageRule[],
  stages: { id: string; name: string; isDefault: boolean }[],
): string | null {
  const byId = new Map(stages.map((s) => [s.id, s]));
  const seen = new Set<string>();
  for (const rule of rules) {
    const stage = byId.get(rule.stageId);
    if (!stage) return 'A rule refers to a deal stage that does not exist';
    if (seen.has(rule.stageId)) return `"${stage.name}" has more than one rule`;
    seen.add(rule.stageId);
    // New deals start here, so a requirement would stop any deal being created.
    if (stage.isDefault) return `"${stage.name}" is the starting stage for new deals, so it cannot have requirements`;
    for (const reqId of rule.requiresStageIds) {
      const req = byId.get(reqId);
      if (!req) return `The rule for "${stage.name}" refers to a deal stage that does not exist`;
      if (reqId === rule.stageId) return `"${stage.name}" cannot require itself`;
    }
  }
  // A needs B and B needs A would mean neither could ever be reached.
  const graph = new Map(rules.map((r) => [r.stageId, r.requiresStageIds]));
  const state = new Map<string, 'visiting' | 'done'>();
  const loop = (id: string): string | null => {
    if (state.get(id) === 'done') return null;
    if (state.get(id) === 'visiting') return byId.get(id)?.name ?? id;
    state.set(id, 'visiting');
    for (const next of graph.get(id) ?? []) {
      const found = loop(next);
      if (found) return found;
    }
    state.set(id, 'done');
    return null;
  };
  for (const id of graph.keys()) {
    const found = loop(id);
    if (found) return `These rules go in a circle through "${found}", so a deal could never reach it`;
  }
  return null;
}

/**
 * The stages a deal still has to go through before it may move to `targetId`.
 * `visited` is every stage the deal has been in. Required stages that no
 * longer exist are ignored, so deleting a stage never locks a deal out.
 */
export function missingStageIds(
  rules: StageRule[],
  targetId: string,
  visited: ReadonlySet<string>,
  existingStageIds: ReadonlySet<string>,
): string[] {
  const rule = rules.find((r) => r.stageId === targetId);
  if (!rule) return [];
  return rule.requiresStageIds.filter((id) => existingStageIds.has(id) && !visited.has(id));
}
