import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Building2, Plus, User } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { useHierarchy, useInvalidate, useMutation } from '@/hooks/queries';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ErrorState, EmptyState, LoadingState, PageHeader } from '@/components/states';
import { HierarchyForm, toHierarchyPayload, type HierarchyFormValues } from '@/components/hierarchies/HierarchyForm';
import { PlaceDialog, type PlaceValues } from '@/components/hierarchies/PlaceDialog';
import { buildTree, flatten, memberName, selfAndBelow, type TreeNode } from '@/lib/hierarchyTree';
import { useToast } from '@/context/ToastContext';
import { usePermissions } from '@/hooks/usePermissions';
import type { HierarchyMember } from '@/types';

/** One hierarchy: its firms and people in their structure. Managers place, move and remove them here. */
export default function HierarchyDetail() {
  const { id } = useParams<{ id: string }>();
  const { data: hierarchy, isLoading, isError } = useHierarchy(id);
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const { can } = usePermissions();
  const canManage = can('hierarchies.manage');

  const [editing, setEditing] = useState(false);
  const [placing, setPlacing] = useState<{ parentId?: string } | null>(null);
  const [moving, setMoving] = useState<HierarchyMember | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const [removing, setRemoving] = useState<HierarchyMember | null>(null);

  const tree = useMemo(() => buildTree(hierarchy?.members ?? []), [hierarchy]);
  const all = useMemo(() => flatten(tree), [tree]);
  const optionFor = (n: TreeNode) => ({ value: n.member.id, label: `${'\u00a0\u00a0'.repeat(n.depth)}${memberName(n.member)}` });
  const placed = useMemo(
    () => new Set((hierarchy?.members ?? []).flatMap((m) => [m.personId, m.companyId]).filter((x): x is string => !!x)),
    [hierarchy],
  );

  const done = (message: string) => {
    invalidate(['hierarchy', 'hierarchies']);
    toast(message);
  };
  const onError = (err: unknown) => toast(getApiErrorMessage(err), 'error');

  const update = useMutation({
    mutationFn: (changes: object) => api.patch(`/hierarchies/${id}`, changes),
    onSuccess: () => {
      setEditing(false);
      done('Saved');
    },
    onError,
  });
  const place = useMutation({
    mutationFn: (v: PlaceValues) => api.post(`/hierarchies/${id}/members`, v),
    onSuccess: () => {
      setPlacing(null);
      done('Placed');
    },
    onError,
  });
  const move = useMutation({
    mutationFn: ({ memberId, parentId }: { memberId: string; parentId: string | null }) =>
      api.patch(`/hierarchies/${id}/members/${memberId}`, { parentId }),
    onSuccess: () => {
      setMoving(null);
      done('Moved');
    },
    onError,
  });
  const remove = useMutation({
    mutationFn: (memberId: string) => api.delete(`/hierarchies/${id}/members/${memberId}`),
    onSuccess: () => {
      setRemoving(null);
      done('Removed from hierarchy');
    },
    onError,
  });

  if (isLoading) return <LoadingState />;
  if (isError || !hierarchy) return <ErrorState message="Failed to load this hierarchy" />;

  const canPlace = canManage && hierarchy.isActive;
  const moveOptions = moving
    ? (() => {
        const blocked = selfAndBelow(tree, moving.id);
        return all.filter((n) => !blocked.has(n.member.id)).map(optionFor);
      })()
    : [];

  return (
    <div>
      <Link to="/settings/hierarchies" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="h-4 w-4" /> Hierarchies (Alpha)
      </Link>
      <PageHeader
        title={hierarchy.name}
        description={`${hierarchy.members.length} ${hierarchy.members.length === 1 ? 'firm or person' : 'firms and people'} placed`}
        action={
          canManage && (
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setEditing(true)}>Rename</Button>
              <Button variant="outline" disabled={update.isPending} onClick={() => update.mutate({ isActive: !hierarchy.isActive })}>
                {hierarchy.isActive ? 'Retire' : 'Restore'}
              </Button>
              {canPlace && (
                <Button onClick={() => setPlacing({})}>
                  <Plus className="h-4 w-4" /> Place
                </Button>
              )}
            </div>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Badge variant={hierarchy.type.colour}>{hierarchy.type.name}</Badge>
        {hierarchy.subtype && <Badge variant={hierarchy.subtype.colour}>{hierarchy.subtype.name}</Badge>}
        {!hierarchy.isActive && <Badge variant="secondary">Retired</Badge>}
      </div>

      {!hierarchy.isActive && (
        <Notice className="mb-4">This hierarchy is retired. Restore it to place more firms or people in it.</Notice>
      )}

      {tree.length === 0 ? (
        <EmptyState
          title="Nobody placed yet"
          description="Place firms and people to build the structure. A person can be in any number of hierarchies."
          action={canPlace && <Button onClick={() => setPlacing({})}>Place</Button>}
        />
      ) : (
        <Card>
          <CardContent className="pt-6">
            <Branch
              nodes={tree}
              canManage={canManage}
              canPlace={canPlace}
              onPlaceUnder={(m) => setPlacing({ parentId: m.id })}
              onMove={(m) => {
                setMoving(m);
                setMoveTo(m.parentId ?? '');
              }}
              onRemove={setRemoving}
            />
          </CardContent>
        </Card>
      )}

      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogHeader><DialogTitle>Edit hierarchy</DialogTitle></DialogHeader>
        <HierarchyForm
          initial={hierarchy}
          onSubmit={(v: HierarchyFormValues) => update.mutate(toHierarchyPayload(v))}
          onCancel={() => setEditing(false)}
          submitting={update.isPending}
        />
      </Dialog>

      <PlaceDialog
        open={placing !== null}
        onClose={() => setPlacing(null)}
        parentOptions={all.map(optionFor)}
        initialParentId={placing?.parentId}
        alreadyPlaced={placed}
        onSubmit={(v) => place.mutate(v)}
        submitting={place.isPending}
      />

      <Dialog open={moving !== null} onOpenChange={(o) => !o && setMoving(null)}>
        <DialogHeader><DialogTitle>Move {moving ? memberName(moving) : ''}</DialogTitle></DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (moving) move.mutate({ memberId: moving.id, parentId: moveTo || null });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="move-parent">Sits under</Label>
            <Select id="move-parent" value={moveTo} placeholder="Top level" options={moveOptions} onValueChange={setMoveTo} />
            <p className="text-xs text-muted-foreground">Everything under it moves with it.</p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMoving(null)}>Cancel</Button>
            <Button type="submit" disabled={move.isPending}>{move.isPending ? 'Moving...' : 'Move'}</Button>
          </DialogFooter>
        </form>
      </Dialog>

      <Dialog size="confirmation" open={removing !== null} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogHeader>
          <DialogTitle>Remove {removing ? memberName(removing) : ''} from this hierarchy?</DialogTitle>
          <DialogDescription>Anything placed under them moves up a level. They stay in any other hierarchies.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => setRemoving(null)}>Cancel</Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => removing && remove.mutate(removing.id)}>
            {remove.isPending ? 'Removing...' : 'Remove'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

function Branch({
  nodes,
  canManage,
  canPlace,
  onPlaceUnder,
  onMove,
  onRemove,
}: {
  nodes: TreeNode[];
  canManage: boolean;
  canPlace: boolean;
  onPlaceUnder: (m: HierarchyMember) => void;
  onMove: (m: HierarchyMember) => void;
  onRemove: (m: HierarchyMember) => void;
}) {
  return (
    <ul className="space-y-1" role="group">
      {nodes.map(({ member: m, children }) => (
        <li key={m.id} role="treeitem" aria-label={memberName(m)}>
          <div className="group flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent/50">
            {m.company ? <Building2 className="h-4 w-4 text-muted-foreground" /> : <User className="h-4 w-4 text-muted-foreground" />}
            {m.company ? (
              <Link to={`/companies/${m.company.id}`} className="font-medium hover:underline">{m.company.name}</Link>
            ) : m.person ? (
              <Link to={`/people/${m.person.id}`} className="font-medium hover:underline">{memberName(m)}</Link>
            ) : (
              <span>{memberName(m)}</span>
            )}
            {m.person && (m.person.title || m.person.company) && (
              <span className="text-xs text-muted-foreground">
                {[m.person.title, m.person.company?.name].filter(Boolean).join(', ')}
              </span>
            )}
            {canManage && (
              <span className="ml-auto flex gap-1">
                {canPlace && (
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onPlaceUnder(m)}>
                    Place under
                  </Button>
                )}
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onMove(m)}>Move</Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => onRemove(m)}>Remove</Button>
              </span>
            )}
          </div>
          {children.length > 0 && (
            <div className="ml-4 border-l pl-3">
              <Branch nodes={children} canManage={canManage} canPlace={canPlace} onPlaceUnder={onPlaceUnder} onMove={onMove} onRemove={onRemove} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
