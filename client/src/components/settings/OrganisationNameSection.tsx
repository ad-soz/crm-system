import { useState } from 'react';
import { api, getApiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { DEFAULT_ORG_NAME, setOrgName, useOrgName } from '@/lib/orgName';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';

export const MAX_ORG_NAME = 60;

/**
 * Settings > Organisation > Organisation name. The name shown at the top left
 * of every screen. Clearing it goes back to the default.
 */
export function OrganisationNameSection() {
  const saved = useOrgName();
  // Remount when the saved name changes, so the box always starts from what is saved.
  return <NameForm key={saved} saved={saved} />;
}

function NameForm({ saved }: { saved: string }) {
  const { toast } = useToast();
  const [draft, setDraft] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clean = draft.trim();
  const tooLong = draft.length > MAX_ORG_NAME;
  const problem = tooLong ? `Keep it to ${MAX_ORG_NAME} characters or fewer` : null;
  const next = clean || DEFAULT_ORG_NAME;
  const dirty = next !== saved;

  const save = async (name: string, message: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.put<{ name: string }>('/branding', { name });
      setOrgName(res.data.name);
      toast(message);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Organisation name</CardTitle>
        <CardDescription>
          The name shown at the top left of every screen, and in the browser tab. Leave it empty to use "{DEFAULT_ORG_NAME}".
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          noValidate
          className="max-w-md space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!problem && dirty) save(clean, 'Organisation name saved');
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="org-name">Name</Label>
            <Input
              id="org-name"
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setError(null);
              }}
              placeholder={DEFAULT_ORG_NAME}
              aria-invalid={!!problem}
              aria-describedby="org-name-help"
              autoComplete="organization"
            />
            <p id="org-name-help" className="text-xs text-muted-foreground">
              {draft.length}/{MAX_ORG_NAME}
            </p>
            {problem && (
              <p role="alert" className="text-xs text-destructive">
                {problem}
              </p>
            )}
          </div>

          {error && (
            <Notice tone="error" role="alert">
              {error}
            </Notice>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!dirty || !!problem || busy}>
              {busy ? 'Saving...' : 'Save'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setDraft(saved)} disabled={!dirty || busy}>
              Discard changes
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="ml-auto"
              onClick={() => save('', 'Back to the default name')}
              disabled={saved === DEFAULT_ORG_NAME || busy}
            >
              Use default name
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}