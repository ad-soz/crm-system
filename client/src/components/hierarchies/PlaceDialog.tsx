import { useEffect, useState } from 'react';
import { Building2, User } from 'lucide-react';
import { useNameSearch } from '@/hooks/queries';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Dialog, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface PlaceValues {
  personId?: string;
  companyId?: string;
  parentId?: string;
}

/**
 * Place a firm or a person in a hierarchy: search by name, pick one, and choose where it sits.
 * `alreadyPlaced` holds the person and firm ids already in this hierarchy, which can't be placed again.
 */
export function PlaceDialog({
  open,
  onClose,
  parentOptions,
  initialParentId,
  alreadyPlaced,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onClose: () => void;
  parentOptions: { value: string; label: string }[];
  initialParentId?: string;
  alreadyPlaced: Set<string>;
  onSubmit: (values: PlaceValues) => void;
  submitting?: boolean;
}) {
  const [kind, setKind] = useState<'person' | 'company'>('person');
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<{ id: string; label: string } | null>(null);
  const [parentId, setParentId] = useState(initialParentId ?? '');
  const { data: results, isFetching } = useNameSearch(kind, search);

  // Start afresh each time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setKind('person');
    setSearch('');
    setChosen(null);
    setParentId(initialParentId ?? '');
  }, [open, initialParentId]);

  const label = (r: { name?: string; firstName?: string; lastName?: string }) => r.name ?? `${r.firstName ?? ''} ${r.lastName ?? ''}`.trim();

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogHeader>
        <DialogTitle>Place in hierarchy</DialogTitle>
      </DialogHeader>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!chosen) return;
          onSubmit({ ...(kind === 'person' ? { personId: chosen.id } : { companyId: chosen.id }), parentId: parentId || undefined });
        }}
      >
        <Tabs
          value={kind}
          onValueChange={(v) => {
            setKind(v as 'person' | 'company');
            setChosen(null);
          }}
        >
          <TabsList>
            <TabsTrigger value="person">Person</TabsTrigger>
            <TabsTrigger value="company">Firm</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="space-y-1.5">
          <Label htmlFor="place-search">{kind === 'person' ? 'Find a person' : 'Find a firm'}</Label>
          <Input
            id="place-search"
            value={search}
            autoComplete="off"
            placeholder={kind === 'person' ? 'Type a first name, last name or email' : 'Type a firm name'}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search.trim() && (
            <Card flat className="max-h-64 overflow-y-auto p-0">
            <ul aria-label="Matches">
              {isFetching && !results && <li className="p-2 text-sm text-muted-foreground">Searching...</li>}
              {results?.length === 0 && <li className="p-2 text-sm text-muted-foreground">No matches.</li>}
              {results?.map((r) => {
                const placed = alreadyPlaced.has(r.id);
                const isChosen = chosen?.id === r.id;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      disabled={placed}
                      aria-pressed={isChosen}
                      onClick={() => setChosen({ id: r.id, label: label(r) })}
                      className={cn(
                        'flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50',
                        isChosen && 'bg-accent font-medium',
                      )}
                    >
                      {kind === 'person' ? <User className="h-4 w-4" /> : <Building2 className="h-4 w-4" />}
                      {label(r)}
                      {placed && <span className="ml-auto text-xs text-muted-foreground">Already in this hierarchy</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
            </Card>
          )}
          {chosen && <p className="text-sm">Placing: <strong>{chosen.label}</strong></p>}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="place-parent">Sits under</Label>
          <Select id="place-parent" value={parentId} placeholder="Top level" options={parentOptions} onValueChange={setParentId} />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!chosen || submitting}>{submitting ? 'Placing...' : 'Place'}</Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
