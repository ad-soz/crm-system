import { useEffect, useState } from 'react';
import { StickyNote } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { useActiveReferenceValues, useInvalidate, useMutation } from '@/hooks/queries';
import { Button } from '@/components/ui/button';
import { Dialog, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/context/ToastContext';
import { usePermissions } from '@/hooks/usePermissions';
import type { Contact } from '@/types';

export const MAX_SUBJECT = 100;
export const MAX_NOTE = 5000;

/**
 * Turn what someone typed into the subject and description a contact is saved
 * with. The subject is the first line (shortened if it is long). When the note
 * has more than that line, or the line was shortened, the whole note is kept as
 * the description, so nothing typed is ever lost.
 */
export function splitNote(text: string): { subject: string; description?: string } {
  const note = text.trim();
  const firstLine = note.split(/\r?\n/).find((l) => l.trim())?.trim() ?? '';
  const subject = firstLine.length > MAX_SUBJECT ? `${firstLine.slice(0, MAX_SUBJECT - 1).trimEnd()}…` : firstLine;
  return note === subject ? { subject } : { subject, description: note };
}

/** What a note is about. The server adds the rest (a deal's person and company, a person's company). */
export interface NoteTarget {
  dealId?: string | null;
  personId?: string | null;
  /** Names to show in the dialog, such as the deal, person and company. */
  labels?: (string | null | undefined)[];
}

const personName = (p?: { firstName?: string; lastName?: string } | null) =>
  p ? `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim() : '';

/** "Acme ERP · Alice Johnson · Acme Ltd", from what the server says the note was saved against. */
function describeWhere(c: Contact): string {
  return [c.deal?.title, personName(c.person), c.company?.name].filter(Boolean).join(' · ');
}

/**
 * A quick way to write a contact note from a deal or a task. One box for the
 * note; the type starts as "Note". The note is saved against the deal, the
 * person and the company (the server works out the ones the caller did not name).
 */
export function QuickNoteDialog({ open, target, onClose }: { open: boolean; target: NoteTarget; onClose: () => void }) {
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const { values: types, isLoading: typesLoading } = useActiveReferenceValues('contact-types');
  const [text, setText] = useState('');
  const [typeId, setTypeId] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A note is the normal thing to write here; fall back to the list's default if "Note" has been retired.
  const noteType = types.find((t) => t.name.toLowerCase() === 'note') ?? types.find((t) => t.isDefault) ?? types[0];

  // Start empty each time it opens.
  useEffect(() => {
    if (open) {
      setText('');
      setTouched(false);
      setError(null);
      setTypeId('');
    }
  }, [open]);
  const chosenType = typeId || noteType?.id || '';

  const save = useMutation({
    mutationFn: async () => {
      const { subject, description } = splitNote(text);
      return (
        await api.post<Contact>('/contacts', {
          typeId: chosenType || undefined,
          subject,
          description,
          dealId: target.dealId || undefined,
          personId: target.personId || undefined,
        })
      ).data;
    },
    onSuccess: (contact) => {
      invalidate(['deal', 'deals', 'person', 'people', 'company', 'contacts', 'tasks', 'dashboard']);
      const where = describeWhere(contact);
      toast(where ? `Note added to ${where}` : 'Note added');
      onClose();
    },
    // Keep the dialog open so what was typed is not lost.
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  const clean = text.trim();
  const problem = !clean ? 'Write a note first' : text.length > MAX_NOTE ? `Keep it under ${MAX_NOTE} characters` : null;
  const labels = (target.labels ?? []).filter(Boolean);

  const submit = () => {
    setTouched(true);
    setError(null);
    if (!problem && !typesLoading) save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogHeader>
        <DialogTitle>Add note</DialogTitle>
      </DialogHeader>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {labels.length > 0 && (
          <p className="text-sm text-muted-foreground">
            Logged against: <span className="font-medium text-foreground">{labels.join(' · ')}</span>
          </p>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="quick-note">Note *</Label>
          <Textarea
            id="quick-note"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={() => setTouched(true)}
            onKeyDown={(e) => {
              // Ctrl+Enter (or Cmd+Enter) saves, so a note can be written without leaving the keyboard.
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                submit();
              }
            }}
            autoFocus
            rows={5}
            aria-invalid={touched && !!problem}
            aria-describedby="quick-note-help"
            placeholder="e.g. Called Alice. Happy with the proposal, wants a revised quote by Friday."
          />
          <p id="quick-note-help" className="text-xs text-muted-foreground">
            Press Ctrl+Enter to save. {clean.length}/{MAX_NOTE}
          </p>
          {touched && problem && (
            <p role="alert" className="text-xs text-destructive">
              {problem}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="quick-note-type">Type</Label>
          <Select
            id="quick-note-type"
            value={chosenType}
            options={types.map((t) => ({ value: t.id, label: t.name }))}
            onValueChange={setTypeId}
            disabled={typesLoading}
          />
        </div>
        {error && (
          <Notice tone="error" role="alert">
            {error}
          </Notice>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending || typesLoading}>
            {save.isPending ? 'Saving...' : 'Add note'}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

/**
 * The "Add note" button, with its dialog. Shown only to people who may log
 * contacts, and only when there is a deal or person to log the note against.
 * `compact` makes it a small icon button for use in a list of tasks.
 */
export function QuickNoteButton({
  target,
  title,
  compact = false,
}: {
  target: NoteTarget;
  /** What the note is about, for the button's accessible name (for example the task title). */
  title?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const { can } = usePermissions();
  if (!can('contacts.create') || (!target.dealId && !target.personId)) return null;
  const name = title ? `Add note: ${title}` : 'Add note';
  return (
    <>
      {compact ? (
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          aria-label={name}
          title="Add note"
          onClick={() => setOpen(true)}
        >
          <StickyNote className="h-3.5 w-3.5" />
        </Button>
      ) : (
        <Button type="button" variant="outline" size="sm" aria-label={name} onClick={() => setOpen(true)}>
          <StickyNote className="h-4 w-4" /> Add note
        </Button>
      )}
      <QuickNoteDialog open={open} target={target} onClose={() => setOpen(false)} />
    </>
  );
}

export { personName };