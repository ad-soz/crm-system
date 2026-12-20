import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { useContacts, useInvalidate, useMutation, useActiveReferenceValues } from '@/hooks/queries';
import { Button } from '@/components/ui/button';
import { Dialog, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorState, EmptyState, PageHeader } from '@/components/states';
import { ListSkeleton } from '@/components/skeletons';
import { ContactForm, type ContactFormValues } from '@/components/forms/ContactForm';
import { FollowUpButton } from '@/components/tasks/FollowUpButton';
import { ContactIcon } from '@/lib/display';
import { formatDate } from '@/lib/utils';
import type { Contact } from '@/types';
import { cleanup } from '@/pages/Companies';
import { useToast } from '@/context/ToastContext';
import { usePermissions } from '@/hooks/usePermissions';

export default function Contacts() {
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selected, setSelected] = useState<Contact | null>(null);
  const invalidate = useInvalidate();
  const { toast } = useToast();
  const { can } = usePermissions();

  const { values: types } = useActiveReferenceValues('contact-types');

  const { data, isLoading, isError } = useContacts(
    typeFilter === 'ALL' ? {} : { typeId: typeFilter },
  );

  const createMutation = useMutation({
    mutationFn: (values: ContactFormValues) => api.post('/contacts', cleanup(values)),
    onSuccess: () => {
      invalidate(['contacts', 'dashboard']);
      setDialogOpen(false);
      toast('Contact logged');
    },
    onError: (err) => toast(getApiErrorMessage(err), 'error'),
  });

  return (
    <div>
      <PageHeader
        title="Contacts"
        description="Calls, emails, meetings and notes"
        action={
          can('contacts.create') && (
            <Button onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" /> Log Contact
            </Button>
          )
        }
      />

      <Tabs value={typeFilter} onValueChange={setTypeFilter} className="mb-4">
        <TabsList>
          <TabsTrigger value="ALL">All</TabsTrigger>
          {types.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>{t.name}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {isLoading && <ListSkeleton />}
      {isError && <ErrorState message="Failed to load contacts" />}
      {data && data.data.length === 0 && (
        <EmptyState title="No contacts" description="Log a call, email, meeting, or note." />
      )}

      {data && data.data.length > 0 && (
        <Card>
          <CardContent className="pt-6">
            <ul className="space-y-4">
              {data.data.map((a) => (
                <li key={a.id} className="flex items-start gap-3 border-b pb-4 last:border-0 last:pb-0">
                  <div className="mt-0.5"><ContactIcon type={a.type} /></div>
                  <div className="flex-1">
                    <button type="button" onClick={() => setSelected(a)} className="text-left text-sm font-medium hover:underline">{a.subject}</button>
                    {a.description && <p className="line-clamp-3 whitespace-pre-wrap text-sm text-muted-foreground">{a.description}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">
                      {a.person && <Link to={`/people/${a.person.id}`} className="hover:underline">{a.person.firstName} {a.person.lastName}</Link>}
                      {a.deal && <Link to={`/deals/${a.deal.id}`} className="hover:underline">{a.person ? ' · ' : ''}{a.deal.title}</Link>}
                      {a.company && <Link to={`/companies/${a.company.id}`} className="hover:underline">{a.person || a.deal ? ' · ' : ''}{a.company.name}</Link>}
                      {a.user && ` · ${a.user.firstName} ${a.user.lastName}`}
                      {` · ${formatDate(a.createdAt)}`}
                    </p>
                  </div>
                  <FollowUpButton contact={a} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogHeader><DialogTitle>Log Contact</DialogTitle></DialogHeader>
        <ContactForm showAssociations onSubmit={(v) => createMutation.mutate(v)} onCancel={() => setDialogOpen(false)} submitting={createMutation.isPending} />
      </Dialog>

      <Dialog size="confirmation" open={!!selected} onOpenChange={(o) => { if (!o) setSelected(null); }}>
        {selected && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 pr-6">
                <ContactIcon type={selected.type} /> {selected.subject}
              </DialogTitle>
              <p className="text-xs text-muted-foreground">
                {selected.type?.name}
                {selected.user && ` · ${selected.user.firstName} ${selected.user.lastName}`}
                {` · ${formatDate(selected.createdAt)}`}
              </p>
            </DialogHeader>
            {selected.description
              ? <p className="whitespace-pre-wrap break-words text-sm">{selected.description}</p>
              : <p className="text-sm text-muted-foreground">No note was written for this contact.</p>}
            <p className="mt-4 text-xs text-muted-foreground">
              {selected.person && <Link to={`/people/${selected.person.id}`} className="hover:underline">{selected.person.firstName} {selected.person.lastName}</Link>}
              {selected.deal && <Link to={`/deals/${selected.deal.id}`} className="hover:underline">{selected.person ? ' · ' : ''}{selected.deal.title}</Link>}
              {selected.company && <Link to={`/companies/${selected.company.id}`} className="hover:underline">{selected.person || selected.deal ? ' · ' : ''}{selected.company.name}</Link>}
            </p>
          </>
        )}
      </Dialog>
    </div>
  );
}
