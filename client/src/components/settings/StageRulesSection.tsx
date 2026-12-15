import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, getApiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { useActiveReferenceValues, useMutation, useStageRules, type StageRule } from '@/hooks/queries';
import { StageBadge } from '@/lib/display';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { LoadingState } from '@/components/states';
import type { ReferenceValue } from '@/types';

/** stage id -> the stage ids it requires. Only stages with at least one requirement are kept. */
type Draft = Record<string, string[]>;

function toDraft(rules: StageRule[]): Draft {
  return Object.fromEntries(rules.filter((r) => r.requiresStageIds.length > 0).map((r) => [r.stageId, r.requiresStageIds]));
}

function toRules(draft: Draft): StageRule[] {
  return Object.entries(draft)
    .filter(([, req]) => req.length > 0)
    .map(([stageId, requiresStageIds]) => ({ stageId, requiresStageIds }));
}

/** Same rules, whatever order they were ticked in. */
function fingerprint(draft: Draft): string {
  return JSON.stringify(
    Object.entries(draft)
      .filter(([, req]) => req.length > 0)
      .map(([id, req]) => [id, [...req].sort()])
      .sort(([a], [b]) => String(a).localeCompare(String(b))),
  );
}

/**
 * Settings > Advanced > Deal stage rules. For each stage, an administrator
 * picks the stages a deal must already have been through before it can move
 * there. A stage with nothing ticked can be reached from any stage.
 */
export function StageRulesSection() {
  const { values: stages, isLoading: stagesLoading } = useActiveReferenceValues('deal-stages');
  const { data: rules, isLoading, error } = useStageRules();

  if (isLoading || stagesLoading) return <LoadingState />;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Deal stage rules</CardTitle>
        <CardDescription>
          Choose which stages a deal must have been through before it can move to another stage. Tick nothing to let a
          stage be reached from anywhere.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error || !rules ? (
          <Notice tone="error" role="alert">
            {getApiErrorMessage(error)}
          </Notice>
        ) : (
          // Remount when the saved rules change, so the draft always starts from what is saved.
          <RulesEditor key={fingerprint(toDraft(rules))} stages={stages} saved={toDraft(rules)} />
        )}
      </CardContent>
    </Card>
  );
}

function RulesEditor({ stages, saved }: { stages: ReferenceValue[]; saved: Draft }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft>(saved);
  const [serverError, setServerError] = useState<string | null>(null);

  const dirty = fingerprint(draft) !== fingerprint(saved);

  const save = useMutation({
    mutationFn: () => api.put('/stage-rules', { rules: toRules(draft) }),
    onSuccess: () => {
      setServerError(null);
      qc.invalidateQueries({ queryKey: ['stage-rules'] });
      // Deals' allowed moves depend on these rules.
      qc.invalidateQueries({ queryKey: ['stage-moves'] });
      toast('Deal stage rules saved');
    },
    onError: (err) => setServerError(getApiErrorMessage(err)),
  });

  const toggle = (stageId: string, requiredId: string, checked: boolean) => {
    setServerError(null);
    setDraft((d) => {
      const current = d[stageId] ?? [];
      const next = checked ? [...new Set([...current, requiredId])] : current.filter((id) => id !== requiredId);
      return { ...d, [stageId]: next };
    });
  };

  // New deals start in the default stage, so it cannot have requirements.
  const ruleStages = stages.filter((s) => !s.isDefault);

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {ruleStages.map((stage) => {
          const required = draft[stage.id] ?? [];
          return (
            <li key={stage.id}>
              <Card flat className="p-3">
              <fieldset className="m-0 min-w-0 border-0 p-0">
                <legend className="px-1">
                  <span className="sr-only">Requirements for {stage.name}</span>
                  <StageBadge stage={stage} />
                </legend>
                <p className="mb-2 text-sm text-muted-foreground">
                  {required.length === 0
                    ? 'No requirements. A deal can move here from any stage.'
                    : 'A deal can only move here after it has been through:'}
                </p>
                <div className="flex flex-wrap gap-x-5 gap-y-2">
                  {stages
                    .filter((s) => s.id !== stage.id)
                    .map((other) => (
                      <label key={other.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-input"
                          checked={required.includes(other.id)}
                          onChange={(e) => toggle(stage.id, other.id, e.target.checked)}
                        />
                        {other.name}
                        <span className="sr-only"> is required before {stage.name}</span>
                      </label>
                    ))}
                </div>
              </fieldset>
              </Card>
            </li>
          );
        })}
      </ul>

      {serverError && (
        <Notice tone="error" role="alert">
          {serverError}
        </Notice>
      )}

      <div className="flex flex-wrap gap-2 border-t pt-4">
        <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
          {save.isPending ? 'Saving...' : 'Save'}
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setDraft(saved);
            setServerError(null);
          }}
          disabled={!dirty || save.isPending}
        >
          Discard changes
        </Button>
      </div>
    </div>
  );
}
