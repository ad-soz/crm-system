import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { DialogFooter } from '@/components/ui/dialog';
import { useReferenceList } from '@/hooks/queries';
import type { Hierarchy } from '@/types';

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100, 'Keep it under 100 characters'),
  typeId: z.string().min(1, 'Choose a type'),
  subtypeId: z.string().optional(),
});

export type HierarchyFormValues = z.infer<typeof schema>;

/** What to send to the server: an empty sub-type means none. */
export function toHierarchyPayload(v: HierarchyFormValues) {
  return { name: v.name.trim(), typeId: v.typeId, subtypeId: v.subtypeId || null };
}

/**
 * Name, type and sub-type of a hierarchy. Only sub-types of the chosen type are offered.
 * Retired types and sub-types can't be newly chosen, but one a hierarchy already has stays on offer.
 */
export function HierarchyForm({
  initial,
  onSubmit,
  onCancel,
  submitting,
  submitLabel = 'Save',
}: {
  initial?: Partial<Hierarchy>;
  onSubmit: (values: HierarchyFormValues) => void;
  onCancel: () => void;
  submitting?: boolean;
  submitLabel?: string;
}) {
  const { data: types } = useReferenceList('hierarchy-types');
  const { data: subtypes } = useReferenceList('hierarchy-subtypes');

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    setValue,
    formState: { errors },
  } = useForm<HierarchyFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: initial?.name ?? '', typeId: initial?.typeId ?? '', subtypeId: initial?.subtypeId ?? '' },
  });

  const typeId = watch('typeId');
  const typeOptions = (types?.values ?? [])
    .filter((t) => t.isActive || t.id === initial?.typeId)
    .map((t) => ({ value: t.id, label: t.isActive ? t.name : `${t.name} (retired)` }));
  const subtypeOptions = useMemo(
    () =>
      (subtypes?.values ?? [])
        .filter((s) => s.hierarchyTypeId === typeId && (s.isActive || s.id === initial?.subtypeId))
        .map((s) => ({ value: s.id, label: s.isActive ? s.name : `${s.name} (retired)` })),
    [subtypes, typeId, initial?.subtypeId],
  );

  // A sub-type of another type no longer fits once the type changes.
  useEffect(() => {
    if (!subtypes) return;
    const subtypeId = getValues('subtypeId');
    if (subtypeId && !subtypeOptions.some((s) => s.value === subtypeId)) setValue('subtypeId', '');
  }, [subtypes, subtypeOptions, getValues, setValue]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor="h-name">Name *</Label>
        <Input id="h-name" {...register('name')} />
        {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="h-type">Type *</Label>
          <Select id="h-type" placeholder="Choose a type" options={typeOptions} {...register('typeId')} />
          {errors.typeId && <p className="text-xs text-destructive">{errors.typeId.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="h-subtype">Sub-type</Label>
          <Select id="h-subtype" placeholder="None" options={subtypeOptions} disabled={!typeId} {...register('subtypeId')} />
          {typeId && subtypeOptions.length === 0 && (
            <p className="text-xs text-muted-foreground">This type has no sub-types. Add them in Settings, Reference data.</p>
          )}
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : submitLabel}</Button>
      </DialogFooter>
    </form>
  );
}
