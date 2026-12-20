import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { api, getApiErrorMessage } from '@/lib/api';
import { useInvalidate } from '@/hooks/queries';

interface SeedResult {
  success: boolean;
  message?: string;
  error?: string;
  summary?: { companies: number; people: number; deals: number; contacts: number; tasks: number };
}

export function TestDataSection() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const invalidate = useInvalidate();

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
        invalidate(['companies', 'companies-all', 'people', 'people-all', 'deals', 'contacts', 'tasks', 'dashboard']);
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
        <p className="text-sm text-muted-foreground">Populate the database with sample companies, people, deals, contacts and tasks.</p>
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
    </div>
  );
}
