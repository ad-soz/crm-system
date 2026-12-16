import { useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, LayoutGrid, List, Copy } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getApiErrorMessage } from '@/lib/api';
import { useInvalidate, useMutation, useActiveReferenceValues, stageMovesQuery, dealsQuery } from '@/hooks/queries';
import type { Deal, ReferenceValue } from '@/types';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { Card } from '@/components/ui/card';
import { Dialog, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ErrorState, PageHeader } from '@/components/states';
import { BoardSkeleton } from '@/components/skeletons';
import { DealForm, type DealFormValues } from '@/components/forms/DealForm';
import { StageChangeDialog } from '@/components/deals/StageChangeDialog';
import { DuplicateDealDialog } from '@/components/deals/DuplicateDealDialog';
import { StageBadge } from '@/lib/display';
import { formatCurrency, formatDate, cn } from '@/lib/utils';
import { cleanup } from '@/pages/Companies';
import { useToast } from '@/context/ToastContext';
import { usePermissions } from '@/hooks/usePermissions';

/** The small copy button on a deal in the board or the table. It must not open the deal or start a drag. */
function DuplicateIcon({ deal, onDuplicate }: { deal: Deal; onDuplicate: (deal: Deal) => void }) {
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className="-mr-1 -mt-1 h-6 w-6 shrink-0"
      aria-label={`Duplicate deal: ${deal.title}`}
      title="Duplicate"
      draggable={false}
      onClick={(e) => {
        e.stopPropagation();
        onDuplicate(deal);
      }}
    >
      <Copy className="h-3.5 w-3.5" aria-hidden />
    </Button>
  );
}

/**
 * "Move to" on a board card. Dragging does not work reliably on phones and tablets, so on a touch
 * screen each card also offers a list of the other stages; choosing one does exactly what dropping
 * the card there does (the stage rules, then the comment). Hidden where a mouse can drag.
 */
function MoveToStage({ deal, stages, onMove }: { deal: Deal; stages: ReferenceValue[]; onMove: (stageId: string) => void }) {
  return (
    // Using the list must not open the deal (a click on the card does that) or start a drag.
    <label className="mt-2 hidden items-center gap-2 text-xs text-muted-foreground touch:flex" onClick={(e) => e.stopPropagation()}>
      <span aria-hidden>Move to</span>
      <Select
        aria-label={`Move ${deal.title} to`}
        value=""
        placeholder="Choose a stage"
        options={stages.filter((s) => s.id !== deal.stageId).map((s) => ({ value: s.id, label: s.name }))}
        onValueChange={(stageId) => stageId && onMove(stageId)}
        draggable={false}
        className="h-8 flex-1 text-xs"
      />
    </label>
  );
}

export default function Deals() {
  const [view, setView] = useState<'board' | 'table'>('board');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dragStage, setDragStage] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState<Deal | null>(null);
  // The deal being dragged, and (once known) the stages the rules rule out for it, with reasons.
  const [drag, setDrag] = useState<{ dealId: string; blocked: Record<string, string> | null } | null>(null);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const { can } = usePermissions();

  // Every deal (up to 500). Asked for the same way as on the Tasks page, so the two share one result. (It used to
  // share a cache entry with the short deal pickers in the forms, so whichever loaded first decided how many the board showed.)
  const { data, isLoading, isError } = useQuery(dealsQuery({ limit: 500 }));
  const { values: stages, isLoading: stagesLoading } = useActiveReferenceValues('deal-stages');

  const createMutation = useMutation({
    mutationFn: (values: DealFormValues) => api.post('/deals', cleanup(values)),
    onSuccess: () => {
      invalidate(['deals', 'pipeline', 'dashboard']);
      setDialogOpen(false);
      toast('Deal created');
    },
    onError: (err) => toast(getApiErrorMessage(err), 'error'),
  });

  // A drop only proposes a move; it happens when a comment is given.
  const [pending, setPending] = useState<{ deal: Deal; toStageId: string } | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  const stageMutation = useMutation({
    mutationFn: ({ id, stageId, stageComment }: { id: string; stageId: string; stageComment: string }) =>
      api.patch(`/deals/${id}`, { stageId, stageComment }),
    onSuccess: () => {
      invalidate(['deals', 'pipeline', 'dashboard', 'deal', 'deal-history', 'stage-moves']);
      setPending(null);
      setMoveError(null);
      toast('Deal moved');
    },
    // Keep the dialog open so what was typed isn't lost.
    onError: (err) => setMoveError(getApiErrorMessage(err)),
  });

  // The title stays on screen while loading or after an error, so it never pops in.
  if (isLoading || stagesLoading) return <div><PageHeader title="Deals" description="Your sales pipeline, stage by stage" /><BoardSkeleton /></div>;
  if (isError || !data) return <div><PageHeader title="Deals" description="Your sales pipeline, stage by stage" /><ErrorState message="Failed to load deals" /></div>;

  const deals = data.data;
  const byStage = (stageId: string) => deals.filter((d) => d.stageId === stageId);
  const stageTotal = (stageId: string) => byStage(stageId).reduce((sum, d) => sum + d.amount, 0);

  const blockedReason = (stageId: string) => drag?.blocked?.[stageId];

  const startDrag = (e: DragEvent, dealId: string) => {
    e.dataTransfer.setData('text/plain', dealId);
    setDrag({ dealId, blocked: null });
    // Find out now which stages the rules rule out, so the board can say so while dragging.
    qc.fetchQuery(stageMovesQuery(dealId)).then(
      (blocked) => setDrag((cur) => (cur?.dealId === dealId ? { dealId, blocked } : cur)),
      () => undefined,
    );
  };

  const handleDrop = async (stageId: string, dealId: string) => {
    setDragStage(null);
    setDrag(null);
    const deal = deals.find((d) => d.id === dealId);
    if (!deal || deal.stageId === stageId || !can('deals.edit')) return;
    // Refuse a move the stage rules forbid now, before asking for a comment.
    let blocked: Record<string, string> = {};
    try {
      blocked = await qc.fetchQuery(stageMovesQuery(deal.id));
    } catch {
      // The server checks the rules again when the move is saved.
    }
    if (blocked[stageId]) {
      toast(blocked[stageId], 'error');
      return;
    }
    setMoveError(null);
    setPending({ deal, toStageId: stageId });
  };

  return (
    <div>
      <PageHeader
        title="Deals"
        description="Your sales pipeline, stage by stage"
        action={
          <div className="flex gap-2">
            <Button variant="outline" size="icon" onClick={() => setView(view === 'board' ? 'table' : 'board')} aria-label="Toggle view">
              {view === 'board' ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
            </Button>
            {can('deals.create') && (
              <Button onClick={() => setDialogOpen(true)}>
                <Plus className="h-4 w-4" /> New Deal
              </Button>
            )}
          </div>
        }
      />

      {view === 'board' ? (
        <div className="-m-4 flex gap-4 overflow-x-auto p-4">
          {stages.map((stage) => (
            <Card
              key={stage.id}
              className={cn(
                'relative flex w-72 flex-shrink-0 flex-col bg-muted/20',
                dragStage === stage.id && (blockedReason(stage.id) ? 'ring-2 ring-destructive' : 'ring-2 ring-primary'),
              )}
              onDragOver={(e) => {
                e.preventDefault();
                setDragStage(stage.id);
              }}
              onDragLeave={(e) => {
                // Moving onto a card inside this column also fires a leave; that is not leaving the column.
                if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                setDragStage((s) => (s === stage.id ? null : s));
              }}
              onDrop={(e) => handleDrop(stage.id, e.dataTransfer.getData('text/plain'))}
            >
              <div className={cn('flex items-center justify-between border-b px-3 py-2', blockedReason(stage.id) && 'opacity-60')}>
                <span className="text-sm font-medium">{stage.name}</span>
                <span className="text-xs text-muted-foreground">{byStage(stage.id).length}</span>
              </div>
              {dragStage === stage.id && blockedReason(stage.id) && (
                // Laid over the column, not part of it, so showing it never moves anything. It ignores the
                // pointer so it cannot start or stop drag events of its own.
                <Card
                  flat
                  role="alert"
                  className="pointer-events-none absolute inset-x-2 top-12 z-10 border-destructive bg-background px-3 py-2 text-xs font-medium text-destructive shadow-md"
                >
                  {blockedReason(stage.id)}
                </Card>
              )}
              <div className={cn('min-h-[120px] flex-1 space-y-2 p-2', blockedReason(stage.id) && 'opacity-60')}>
                {byStage(stage.id).map((d) => (
                  <Card
                    flat
                    key={d.id}
                    draggable={can('deals.edit')}
                    onDragStart={(e) => startDrag(e, d.id)}
                    onDragEnd={() => {
                      setDrag(null);
                      setDragStage(null);
                    }}
                    onClick={() => navigate(`/deals/${d.id}`)}
                    className="cursor-pointer bg-background p-3 shadow-sm hover:shadow"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium">{d.title}</p>
                      {can('deals.create') && <DuplicateIcon deal={d} onDuplicate={setDuplicating} />}
                    </div>
                    <p className="text-sm text-muted-foreground">{formatCurrency(d.amount)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {d.company?.name}
                      {d.person && ` · ${d.person.firstName} ${d.person.lastName}`}
                    </p>
                    {can('deals.edit') && <MoveToStage deal={d} stages={stages} onMove={(stageId) => handleDrop(stageId, d.id)} />}
                  </Card>
                ))}
              </div>
              <div className={cn('border-t px-3 py-2 text-xs font-medium text-muted-foreground', blockedReason(stage.id) && 'opacity-60')}>
                Total: {formatCurrency(stageTotal(stage.id))}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Stage</TableHead>
              <TableHead>Amount</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Owner</TableHead>
              <TableHead>Close date</TableHead>
              <TableHead><span className="sr-only">Actions</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {deals.map((d) => (
              <TableRow key={d.id} className="cursor-pointer" onClick={() => navigate(`/deals/${d.id}`)}>
                <TableCell className="font-medium">{d.title}</TableCell>
                <TableCell><StageBadge stage={d.stage} /></TableCell>
                <TableCell>{formatCurrency(d.amount)}</TableCell>
                <TableCell>{d.company?.name ?? '-'}</TableCell>
                <TableCell>{d.owner ? `${d.owner.firstName} ${d.owner.lastName}` : '-'}</TableCell>
                <TableCell>{formatDate(d.expectedCloseDate)}</TableCell>
                <TableCell className="text-right">{can('deals.create') && <DuplicateIcon deal={d} onDuplicate={setDuplicating} />}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <StageChangeDialog
        open={pending !== null}
        dealTitle={pending?.deal.title ?? ''}
        from={pending?.deal.stage}
        to={stages.find((s) => s.id === pending?.toStageId)}
        submitting={stageMutation.isPending}
        error={moveError}
        onConfirm={(stageComment) =>
          pending && stageMutation.mutate({ id: pending.deal.id, stageId: pending.toStageId, stageComment })
        }
        onCancel={() => {
          setPending(null);
          setMoveError(null);
        }}
      />

      <DuplicateDealDialog deal={duplicating} onClose={() => setDuplicating(null)} />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogHeader><DialogTitle>New Deal</DialogTitle></DialogHeader>
        <DealForm onSubmit={(v) => createMutation.mutate(v)} onCancel={() => setDialogOpen(false)} submitting={createMutation.isPending} />
      </Dialog>
    </div>
  );
}
