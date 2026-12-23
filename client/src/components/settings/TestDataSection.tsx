import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';
import { api, getApiErrorMessage } from '@/lib/api';
import { useInvalidate, useRecentPreview, useTestDataStatus } from '@/hooks/queries';

const MAX_DAYS = 90;

interface DeleteRecentResult {
  since: string;
  deleted: { companies: number; people: number; deals: number; contacts: number; tasks: number; testUsers: number };
  backup: string | null;
}

const describeCounts = (c: { companies: number; people: number; deals: number; contacts: number; tasks: number; testUsers: number }) =>
  `${c.companies} companies, ${c.people} people, ${c.deals} deals, ${c.contacts} contacts, ${c.tasks} tasks and ${c.testUsers} test sign-in accounts`;

interface SeedResult {
  success: boolean;
  message?: string;
  error?: string;
  summary?: { companies: number; people: number; deals: number; contacts: number; tasks: number };
}

interface CleanupResult {
  removed: Record<'Company' | 'Person' | 'Deal' | 'Contact' | 'Task', number>;
  kept: Record<'Company' | 'Person' | 'Deal' | 'Contact' | 'Task', number>;
  protectedCount: number;
}

const ALL_KEYS = ['companies', 'companies-all', 'people', 'people-all', 'deals', 'contacts', 'tasks', 'dashboard', 'hierarchy', 'hierarchies', 'test-data'];

export function TestDataSection() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const invalidate = useInvalidate();
  const { data: status } = useTestDataStatus();

  // Clean up
  const [keepText, setKeepText] = useState('50');
  const [confirming, setConfirming] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [cleanMessage, setCleanMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Delete recent records
  const [daysText, setDaysText] = useState('7');
  const days = /^\d+$/.test(daysText.trim()) ? Number(daysText.trim()) : NaN;
  const daysValid = Number.isInteger(days) && days >= 1 && days <= MAX_DAYS;
  const { data: recent } = useRecentPreview(daysValid ? days : null);
  const recentTotal = recent ? Object.values(recent.counts).reduce((a, b) => a + b, 0) : 0;
  const [confirmingRecent, setConfirmingRecent] = useState(false);
  const [deletingRecent, setDeletingRecent] = useState(false);
  const [recentMessage, setRecentMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const onDeleteRecent = async () => {
    setDeletingRecent(true);
    setRecentMessage(null);
    try {
      const { data } = await api.post<DeleteRecentResult>('/setup/test-data/delete-recent', { days });
      setRecentMessage({
        type: 'success',
        text: `✓ Deleted ${describeCounts(data.deleted)}.` + (data.backup ? ` A backup was made first: ${data.backup} (Settings, Backups).` : ''),
      });
      invalidate([...ALL_KEYS, 'backups']);
    } catch (err) {
      setRecentMessage({ type: 'error', text: getApiErrorMessage(err) });
    } finally {
      setDeletingRecent(false);
      setConfirmingRecent(false);
    }
  };

  useEffect(() => {
    if (status) setKeepText(String(status.keep));
  }, [status?.keep]); // eslint-disable-line react-hooks/exhaustive-deps

  const maxKeep = status?.maxKeep ?? 10_000;
  const keep = /^\d+$/.test(keepText.trim()) ? Number(keepText.trim()) : NaN;
  const keepValid = Number.isInteger(keep) && keep >= 0 && keep <= maxKeep;
  const total = status ? Object.values(status.tracked).reduce((a, b) => a + b, 0) : 0;

  const onSeedData = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const { data } = await api.post<SeedResult>('/setup/seed-data');

      if (data.success) {
        const s = data.summary;
        setMessage({
          type: 'success',
          text: `✓ Test data created: ${s?.companies} companies, ${s?.people} people, ${s?.deals} deals, ${s?.contacts} contacts, ${s?.tasks} tasks`,
        });
        invalidate(ALL_KEYS);
      } else {
        setMessage({
          type: 'error',
          text: data.message || data.error || 'Could not seed data',
        });
      }
    } catch (err) {
      setMessage({
        type: 'error',
        text: getApiErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  };

  const onCleanUp = async () => {
    setCleaning(true);
    setCleanMessage(null);
    try {
      // The number to keep is remembered, so it is the same next time.
      if (status && keep !== status.keep) await api.put('/setup/test-data/keep', { keep });
      const { data } = await api.post<CleanupResult>('/setup/test-data/cleanup', {});
      const k = data.kept;
      const removed = Object.values(data.removed).reduce((a, b) => a + b, 0);
      setCleanMessage({
        type: 'success',
        text:
          `✓ Removed ${removed.toLocaleString('en-US')} sample records. Left: ${k.Company} companies, ${k.Person} people, ${k.Deal} deals, ${k.Contact} contacts, ${k.Task} tasks.` +
          (data.protectedCount > 0 ? ` ${data.protectedCount} sample records were kept because real records refer to them.` : ''),
      });
      invalidate(ALL_KEYS);
    } catch (err) {
      setCleanMessage({ type: 'error', text: getApiErrorMessage(err) });
    } finally {
      setCleaning(false);
      setConfirming(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Test Data</h2>
        <p className="text-sm text-muted-foreground">Populate the database with sample companies, people, deals, contacts and tasks, and clean them up again.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Seed Test Data</CardTitle>
          <CardDescription>Create realistic sample data for testing and demo purposes.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {message && (
            <Notice tone={message.type === 'success' ? 'success' : 'error'}>
              {message.text}
            </Notice>
          )}
          <Button onClick={onSeedData} disabled={loading}>
            {loading ? 'Creating test data...' : 'Create Sample Data'}
          </Button>
          <p className="text-xs text-muted-foreground">
            Each click adds 1,000 companies, 1,000 people, 1,000 deals in various stages, 1,000 contacts and 100 tasks,
            owned by the app's users. Clicking again adds another batch. This can take a few seconds.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Clean up sample data</CardTitle>
          <CardDescription>
            Delete sample data down to a small set. Only records made by Create Sample Data are removed; anything entered by hand is never touched.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {cleanMessage && (
            <Notice tone={cleanMessage.type === 'success' ? 'success' : 'error'}>{cleanMessage.text}</Notice>
          )}
          {status && (
            <p className="text-sm text-muted-foreground" data-testid="sample-counts">
              Sample data now: {status.tracked.companies.toLocaleString('en-US')} companies, {status.tracked.people.toLocaleString('en-US')} people,{' '}
              {status.tracked.deals.toLocaleString('en-US')} deals, {status.tracked.contacts.toLocaleString('en-US')} contacts,{' '}
              {status.tracked.tasks.toLocaleString('en-US')} tasks.
            </p>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56 space-y-1.5">
              <Label htmlFor="keep-count">Rows to keep, on average, of each kind</Label>
              <Input
                id="keep-count"
                type="number"
                inputMode="numeric"
                min={0}
                max={maxKeep}
                step={1}
                value={keepText}
                aria-invalid={!keepValid}
                onChange={(e) => setKeepText(e.target.value)}
              />
            </div>
            <Button variant="destructive" disabled={!keepValid || cleaning || total === 0} onClick={() => setConfirming(true)}>
              Clean up sample data
            </Button>
          </div>
          {!keepValid && <p className="text-xs text-destructive">Enter a whole number from 0 to {maxKeep.toLocaleString('en-US')}.</p>}
          <p className="text-xs text-muted-foreground">
            A random set of sample companies stays, with their people, deals, contacts and tasks, so what is left still fits together. Each kind ends up
            near this number, not exactly on it. The number is remembered for next time (it starts at {status?.defaultKeep ?? 50}).
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Delete recent records</CardTitle>
          <CardDescription>
            Delete every company, person, deal, contact and task created in the last few days, whoever made it, and the
            automated tests' sign-in accounts. Real users, reference lists, hierarchies and settings are kept. A backup is made first.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {recentMessage && <Notice tone={recentMessage.type === 'success' ? 'success' : 'error'}>{recentMessage.text}</Notice>}
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56 space-y-1.5">
              <Label htmlFor="recent-days">Created in the last (days)</Label>
              <Input
                id="recent-days"
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_DAYS}
                step={1}
                value={daysText}
                aria-invalid={!daysValid}
                onChange={(e) => setDaysText(e.target.value)}
              />
            </div>
            <Button variant="destructive" disabled={!daysValid || !recent || recentTotal === 0 || deletingRecent} onClick={() => setConfirmingRecent(true)}>
              Delete recent records
            </Button>
          </div>
          {!daysValid && <p className="text-xs text-destructive">Enter a whole number of days from 1 to {MAX_DAYS}.</p>}
          {daysValid && recent && (
            <p className="text-sm text-muted-foreground" data-testid="recent-counts">
              Created since {new Date(recent.since).toLocaleString()}: {describeCounts(recent.counts)}.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Older records that pointed at a deleted one are kept and lose only that link, for example an older contact about a new deal.
          </p>
        </CardContent>
      </Card>

      <Dialog size="confirmation" open={confirmingRecent} onOpenChange={(o) => !o && !deletingRecent && setConfirmingRecent(false)}>
        <DialogHeader>
          <DialogTitle>Delete records from the last {daysValid ? days : ''} days?</DialogTitle>
          <DialogDescription>
            This deletes {recent ? describeCounts(recent.counts) : 'them'}. A backup is made first, so an administrator can restore it; otherwise it can't be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={deletingRecent} onClick={() => setConfirmingRecent(false)}>Cancel</Button>
          <Button variant="destructive" disabled={deletingRecent} onClick={onDeleteRecent}>
            {deletingRecent ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog size="confirmation" open={confirming} onOpenChange={(o) => !o && !cleaning && setConfirming(false)}>
        <DialogHeader>
          <DialogTitle>Clean up sample data?</DialogTitle>
          <DialogDescription>
            This deletes most of the {total.toLocaleString('en-US')} sample records, leaving about {keepValid ? keep : 0} of each kind. It can't be undone.
            Records you entered yourself are not touched.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={cleaning} onClick={() => setConfirming(false)}>Cancel</Button>
          <Button variant="destructive" disabled={cleaning || !keepValid} onClick={onCleanUp}>
            {cleaning ? 'Cleaning up...' : 'Clean up'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
