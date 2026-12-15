import { Test } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StageRulesService } from './stage-rules.service';
import { DEFAULT_STAGE_RULES, STAGE_RULES_KEY, missingStageIds, parseStageRules, validateStageRules } from './stage-rules';

const STAGES = [
  { id: 'stage-lead', name: 'Lead', isDefault: true },
  { id: 'stage-qualified', name: 'Qualified', isDefault: false },
  { id: 'stage-proposal', name: 'Proposal', isDefault: false },
  { id: 'stage-negotiation', name: 'Negotiation', isDefault: false },
  { id: 'stage-won', name: 'Won', isDefault: false },
  { id: 'stage-lost', name: 'Lost', isDefault: false },
];
const ALL_IDS = new Set(STAGES.map((s) => s.id));

describe('stage rules (pure)', () => {
  it('starts with: Won needs Proposal, Lost needs nothing', () => {
    expect(DEFAULT_STAGE_RULES).toEqual([{ stageId: 'stage-won', requiresStageIds: ['stage-proposal'] }]);
    expect(missingStageIds(DEFAULT_STAGE_RULES, 'stage-won', new Set(['stage-lead']), ALL_IDS)).toEqual(['stage-proposal']);
    // Lost can be reached from anywhere, even straight from Lead.
    expect(missingStageIds(DEFAULT_STAGE_RULES, 'stage-lost', new Set(['stage-lead']), ALL_IDS)).toEqual([]);
  });

  it('allows Won once the deal has been through Proposal', () => {
    const visited = new Set(['stage-lead', 'stage-proposal', 'stage-negotiation']);
    expect(missingStageIds(DEFAULT_STAGE_RULES, 'stage-won', visited, ALL_IDS)).toEqual([]);
  });

  it('ignores a required stage that no longer exists', () => {
    const existing = new Set(['stage-lead', 'stage-won']);
    expect(missingStageIds(DEFAULT_STAGE_RULES, 'stage-won', new Set(['stage-lead']), existing)).toEqual([]);
  });

  it('uses the defaults when nothing is stored, and when the stored value is unreadable', () => {
    expect(parseStageRules(null)).toEqual(DEFAULT_STAGE_RULES);
    expect(parseStageRules(undefined)).toEqual(DEFAULT_STAGE_RULES);
    expect(parseStageRules('not json')).toEqual(DEFAULT_STAGE_RULES);
    expect(parseStageRules('{"a":1}')).toEqual(DEFAULT_STAGE_RULES);
    expect(parseStageRules('[{"stageId":1}]')).toEqual(DEFAULT_STAGE_RULES);
  });

  it('treats a saved empty list as "no rules", not as the defaults', () => {
    expect(parseStageRules('[]')).toEqual([]);
  });

  it('accepts sensible rules', () => {
    const rules = [
      { stageId: 'stage-negotiation', requiresStageIds: ['stage-proposal'] },
      { stageId: 'stage-won', requiresStageIds: ['stage-proposal', 'stage-negotiation'] },
    ];
    expect(validateStageRules(rules, STAGES)).toBeNull();
  });

  it('rejects unknown stages, self-reference, duplicates and the starting stage', () => {
    expect(validateStageRules([{ stageId: 'nope', requiresStageIds: [] }], STAGES)).toMatch(/does not exist/);
    expect(validateStageRules([{ stageId: 'stage-won', requiresStageIds: ['nope'] }], STAGES)).toMatch(/does not exist/);
    expect(validateStageRules([{ stageId: 'stage-won', requiresStageIds: ['stage-won'] }], STAGES)).toMatch(/itself/);
    expect(
      validateStageRules(
        [
          { stageId: 'stage-won', requiresStageIds: ['stage-proposal'] },
          { stageId: 'stage-won', requiresStageIds: ['stage-qualified'] },
        ],
        STAGES,
      ),
    ).toMatch(/more than one rule/);
    expect(validateStageRules([{ stageId: 'stage-lead', requiresStageIds: ['stage-won'] }], STAGES)).toMatch(/starting stage/);
  });

  it('rejects rules that go in a circle', () => {
    const rules = [
      { stageId: 'stage-proposal', requiresStageIds: ['stage-negotiation'] },
      { stageId: 'stage-negotiation', requiresStageIds: ['stage-proposal'] },
    ];
    expect(validateStageRules(rules, STAGES)).toMatch(/circle/);
  });
});

describe('StageRulesService', () => {
  let service: StageRulesService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      appSetting: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
      dealStage: { findMany: jest.fn().mockResolvedValue(STAGES) },
      dealStageChange: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const module = await Test.createTestingModule({
      providers: [StageRulesService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = module.get(StageRulesService);
  });

  it('returns the default rules until an administrator saves their own', async () => {
    expect(await service.get()).toEqual(DEFAULT_STAGE_RULES);
  });

  it('saves rules, dropping empty ones and duplicates', async () => {
    const saved = await service.set([
      { stageId: 'stage-won', requiresStageIds: ['stage-proposal', 'stage-proposal'] },
      { stageId: 'stage-negotiation', requiresStageIds: [] },
    ]);
    expect(saved).toEqual([{ stageId: 'stage-won', requiresStageIds: ['stage-proposal'] }]);
    const call = prisma.appSetting.upsert.mock.calls[0][0];
    expect(call.where).toEqual({ key: STAGE_RULES_KEY });
    expect(JSON.parse(call.update.value)).toEqual(saved);
  });

  it('can save "no rules" at all', async () => {
    expect(await service.set([])).toEqual([]);
    expect(prisma.appSetting.upsert.mock.calls[0][0].update.value).toBe('[]');
    prisma.appSetting.findUnique.mockResolvedValue({ value: '[]' });
    expect(await service.get()).toEqual([]);
  });

  it('refuses invalid rules and saves nothing', async () => {
    await expect(service.set([{ stageId: 'stage-won', requiresStageIds: ['stage-won'] }])).rejects.toThrow(BadRequestException);
    expect(prisma.appSetting.upsert).not.toHaveBeenCalled();
  });

  describe('blockedMoves', () => {
    it('blocks Won for a deal that has not been through Proposal, and says why', async () => {
      const blocked = await service.blockedMoves('d1', 'stage-lead');
      expect(Object.keys(blocked)).toEqual(['stage-won']);
      expect(blocked['stage-won']).toMatch(/can't move to "Won" until it has been through "Proposal"/);
    });

    it('never blocks Lost, from any stage', async () => {
      for (const from of ['stage-lead', 'stage-qualified', 'stage-proposal', 'stage-negotiation']) {
        expect(await service.blockedMoves('d1', from)).not.toHaveProperty('stage-lost');
      }
    });

    it('blocks nothing once the deal has been through Proposal', async () => {
      prisma.dealStageChange.findMany.mockResolvedValue([{ fromStageId: 'stage-lead', toStageId: 'stage-proposal' }]);
      expect(await service.blockedMoves('d1', 'stage-negotiation')).toEqual({});
    });

    it('does not block the stage the deal is already in', async () => {
      prisma.appSetting.findUnique.mockResolvedValue({
        value: JSON.stringify([{ stageId: 'stage-won', requiresStageIds: ['stage-proposal'] }]),
      });
      expect(await service.blockedMoves('d1', 'stage-won')).toEqual({});
    });

    it('blocks nothing, and looks nothing up, when there are no rules', async () => {
      prisma.appSetting.findUnique.mockResolvedValue({ value: '[]' });
      expect(await service.blockedMoves('d1', 'stage-lead')).toEqual({});
      expect(prisma.dealStageChange.findMany).not.toHaveBeenCalled();
    });

    it('gives the same answer as the check made when a move is saved', async () => {
      const blocked = await service.blockedMoves('d1', 'stage-lead');
      await expect(
        service.assertAllowed({ targetStageId: 'stage-won', currentStageId: 'stage-lead', dealId: 'd1' }),
      ).rejects.toThrow(blocked['stage-won']);
    });
  });

  describe('assertAllowed', () => {
    it("refuses Won for a deal that hasn't been through Proposal, and names the stage", async () => {
      prisma.dealStageChange.findMany.mockResolvedValue([{ fromStageId: 'stage-lead', toStageId: 'stage-qualified' }]);
      await expect(
        service.assertAllowed({ targetStageId: 'stage-won', currentStageId: 'stage-qualified', dealId: 'd1' }),
      ).rejects.toThrow(/can't move to "Won" until it has been through "Proposal"/);
    });

    it('allows Won once the history shows Proposal', async () => {
      prisma.dealStageChange.findMany.mockResolvedValue([
        { fromStageId: 'stage-lead', toStageId: 'stage-proposal' },
        { fromStageId: 'stage-proposal', toStageId: 'stage-qualified' },
      ]);
      await expect(
        service.assertAllowed({ targetStageId: 'stage-won', currentStageId: 'stage-qualified', dealId: 'd1' }),
      ).resolves.toBeUndefined();
    });

    it('allows Won straight from Proposal (the current stage counts as visited)', async () => {
      await expect(
        service.assertAllowed({ targetStageId: 'stage-won', currentStageId: 'stage-proposal', dealId: 'd1' }),
      ).resolves.toBeUndefined();
    });

    it('allows Lost from any stage, including Lead', async () => {
      for (const from of ['stage-lead', 'stage-qualified', 'stage-proposal', 'stage-negotiation']) {
        await expect(
          service.assertAllowed({ targetStageId: 'stage-lost', currentStageId: from, dealId: 'd1' }),
        ).resolves.toBeUndefined();
      }
    });

    it('does not look anything up for a stage with no rule', async () => {
      await service.assertAllowed({ targetStageId: 'stage-lost', currentStageId: 'stage-lead', dealId: 'd1' });
      expect(prisma.dealStageChange.findMany).not.toHaveBeenCalled();
    });

    it('stops a new deal being created straight into Won', async () => {
      await expect(service.assertAllowed({ targetStageId: 'stage-won' })).rejects.toThrow(/new deal can't start in "Won"/);
    });

    it('allows a new deal in a stage with no rule', async () => {
      await expect(service.assertAllowed({ targetStageId: 'stage-lead' })).resolves.toBeUndefined();
    });

    it('lists every missing stage when a rule needs several', async () => {
      prisma.appSetting.findUnique.mockResolvedValue({
        value: JSON.stringify([{ stageId: 'stage-won', requiresStageIds: ['stage-proposal', 'stage-negotiation'] }]),
      });
      await expect(
        service.assertAllowed({ targetStageId: 'stage-won', currentStageId: 'stage-lead', dealId: 'd1' }),
      ).rejects.toThrow(/"Proposal", "Negotiation"/);
    });

    it('lets everything through when an administrator has removed all rules', async () => {
      prisma.appSetting.findUnique.mockResolvedValue({ value: '[]' });
      await expect(
        service.assertAllowed({ targetStageId: 'stage-won', currentStageId: 'stage-lead', dealId: 'd1' }),
      ).resolves.toBeUndefined();
    });
  });
});
