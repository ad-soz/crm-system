import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { useHierarchies, useInvalidate, useMutation, useReferenceList } from '@/hooks/queries';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { ErrorState, EmptyState, PageHeader } from '@/components/states';
import { TableSkeleton } from '@/components/skeletons';
import { HierarchyForm, toHierarchyPayload, type HierarchyFormValues } from '@/components/hierarchies/HierarchyForm';
import { useToast } from '@/context/ToastContext';
import { usePermissions } from '@/hooks/usePermissions';
import type { Hierarchy } from '@/types';

/** Hierarchies menu: every hierarchy, filtered by type and sub-type. Managers can add, rename and retire them. */
export default function Hierarchies() {
  const navigate = useNavigate();
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const { can } = usePermissions();
  const canManage = can('hierarchies.manage');

  const [typeId, setTypeId] = useState('');
  const [subtypeId, setSubtypeId] = useState('');
  const [showRetired, setShowRetired] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Hierarchy | null>(null);

  const { data: types } = useReferenceList('hierarchy-types');
  const { data: subtypes } = useReferenceList('hierarchy-subtypes');
  const { data, isLoading, isError } = useHierarchies({ typeId: typeId || undefined, subtypeId: subtypeId || undefined });

  const subtypeOptions = useMemo(
    () => (subtypes?.values ?? []).filter((s) => !typeId || s.hierarchyTypeId === typeId).map((s) => ({ value: s.id, label: s.name })),
    [subtypes, typeId],
  );
  const rows = (data ?? []).filter((h) => showRetired || h.isActive);
  const retiredCount = (data ?? []).filter((h) => !h.isActive).length;

  const done = (message: string) => {
    invalidate(['hierarchies', 'hierarchy']);
    toast(message);
  };
  const onError = (err: unknown) => toast(getApiErrorMessage(err), 'error');

  const create = useMutation({
    mutationFn: (v: HierarchyFormValues) => api.post<Hierarchy>('/hierarchies', toHierarchyPayload(v)),
    onSuccess: (res) => {
      setCreating(false);
      done('Hierarchy created');
      navigate(`/settings/hierarchies/${res.data.id}`);
    },
    onError,
  });
  const update = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: object }) => api.patch(`/hierarchies/${id}`, changes),
    onSuccess: () => {
      setEditing(null);
      done('Saved');
    },
    onError,
  });

  return (
    <div>
      <PageHeader
        title="Hierarchies (Alpha)"
        description="Finance, line, project and other structures of firms and people"
        action={
          canManage && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" /> New Hierarchy
            </Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="w-48 space-y-1.5">
          <Label htmlFor="filter-type">Type</Label>
          <Select
            id="filter-type"
            value={typeId}
            placeholder="All types"
            options={(types?.values ?? []).map((t) => ({ value: t.id, label: t.name }))}
            onValueChange={(v) => {
              setTypeId(v);
              setSubtypeId('');
            }}
          />
        </div>
        <div className="w-48 space-y-1.5">
          <Label htmlFor="filter-subtype">Sub-type</Label>
          <Select id="filter-subtype" value={subtypeId} placeholder="All sub-types" options={subtypeOptions} onValueChange={setSubtypeId} />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm text-muted-foreground">
          <input type="checkbox" className="h-4 w-4 rounded border-input" checked={showRetired} onChange={(e) => setShowRetired(e.target.checked)} />
          Show retired{retiredCount > 0 ? ` (${retiredCount})` : ''}
        </label>
      </div>

      {isLoading && <TableSkeleton columns={5} />}
      {isError && <ErrorState message="Failed to load hierarchies" />}
      {data && rows.length === 0 && (
        <EmptyState
          title={typeId || subtypeId ? 'No hierarchies of this kind' : 'No hierarchies yet'}
          description="A hierarchy places firms and people in a structure, such as a finance chain or a project team."
          action={canManage && <Button onClick={() => setCreating(true)}>New Hierarchy</Button>}
        />
      )}
      {rows.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Sub-type</TableHead>
              <TableHead>Placed</TableHead>
              {canManage && <TableHead className="text-right">Actions</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((h) => (
              <TableRow key={h.id} className="cursor-pointer" onClick={() => navigate(`/settings/hierarchies/${h.id}`)}>
                <TableCell className="font-medium">
                  {h.name} {!h.isActive && <Badge variant="secondary">Retired</Badge>}
                </TableCell>
                <TableCell><Badge variant={h.type.colour}>{h.type.name}</Badge></TableCell>
                <TableCell>{h.subtype ? <Badge variant={h.subtype.colour}>{h.subtype.name}</Badge> : '-'}</TableCell>
                <TableCell>{h._count?.members ?? 0}</TableCell>
                {canManage && (
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(h)}>Rename</Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={update.isPending}
                      onClick={() => update.mutate({ id: h.id, changes: { isActive: !h.isActive } })}
                    >
                      {h.isActive ? 'Retire' : 'Restore'}
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogHeader><DialogTitle>New Hierarchy</DialogTitle></DialogHeader>
        <HierarchyForm submitLabel="Create" onSubmit={(v) => create.mutate(v)} onCancel={() => setCreating(false)} submitting={create.isPending} />
      </Dialog>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogHeader><DialogTitle>Edit hierarchy</DialogTitle></DialogHeader>
        {editing && (
          <HierarchyForm
            initial={editing}
            onSubmit={(v) => update.mutate({ id: editing.id, changes: toHierarchyPayload(v) })}
            onCancel={() => setEditing(null)}
            submitting={update.isPending}
          />
        )}
      </Dialog>
    </div>
  );
}
