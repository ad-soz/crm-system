import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';
import { api, getApiErrorMessage } from '@/lib/api';
import { useInvalidate, useRecentPreview } from '@/hooks/queries';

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

const ALL_KEYS = ['companies', 'companies-all', 'people', 'people-all', 'deals', 'contacts', 'tasks', 'dashboard', 'hierarchy', 'hierarchies', 'test-data'];

export function TestDataSection() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const invalidate = useInvalidate();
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

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Test Data</h2>
        <p className="text-sm text-muted-foreground">Populate the database with sample companies, people, deals, contacts and tasks, and delete recent records.</p>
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

    </div>
  );
}
