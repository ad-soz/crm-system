import { useEffect, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useToast } from '@/context/ToastContext';
import { getApiErrorMessage } from '@/lib/api';
import { type Theme } from '@/lib/theme';
import { ThemeEditor } from '@/components/appearance/ThemeEditor';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export type Scope = 'mine' | 'org';

/**
 * The theme editor with its live preview and Save / Discard / Reset buttons.
 * Used for a person's own look (Settings > Appearance) and for the organisation
 * default (Settings > Organisation > Navigation).
 */
export function ThemePanel({ scope, initial, showHeading = true }: { scope: Scope; initial: Theme; showHeading?: boolean }) {
  const { org, mine, setPreview, saveMine, clearMine, saveOrg, clearOrg } = useTheme();
  const { toast } = useToast();
  const [draft, setDraft] = useState<Theme>(initial);
  const [busy, setBusy] = useState(false);

  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  // Live preview: the whole app shows the draft while this panel is open. The organisation default is only
  // previewed once it has been changed, so opening it does not switch an administrator away from their own look.
  const previewing = scope === 'mine' || dirty;
  useEffect(() => {
    setPreview(previewing ? draft : null);
  }, [draft, previewing, setPreview]);
  useEffect(() => () => setPreview(null), [setPreview]);
  const hasSaved = scope === 'mine' ? mine !== null : org !== null;

  const run = async (action: () => Promise<void>, message: string) => {
    setBusy(true);
    try {
      await action();
      toast(message);
    } catch (err) {
      toast(getApiErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(
      () => (scope === 'mine' ? saveMine(draft) : saveOrg(draft)),
      scope === 'mine' ? 'Your appearance was saved' : 'Organisation default saved',
    );

  const reset = () =>
    run(
      () => (scope === 'mine' ? clearMine() : clearOrg()),
      scope === 'mine' ? 'Now using the organisation default' : 'Organisation default reset',
    );

  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        {showHeading && (
          <div>
            <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold">
              {scope === 'mine' ? 'My appearance' : 'Organisation default'}
              {scope === 'mine' && (
                <Badge variant={mine ? 'info' : 'secondary'}>
                  {mine ? 'Personal settings' : 'Following organisation default'}
                </Badge>
              )}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {scope === 'mine'
                ? 'These settings apply only to you, on any device you sign in from.'
                : "Used by everyone who hasn't chosen their own settings, including the sign-in page. While you edit, the app shows your draft."}
            </p>
          </div>
        )}
        <ThemeEditor value={draft} onChange={setDraft} />
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <Button onClick={save} disabled={!dirty || busy}>
            {busy ? 'Saving...' : 'Save'}
          </Button>
          <Button variant="outline" onClick={() => setDraft(initial)} disabled={!dirty || busy}>
            Discard changes
          </Button>
          <Button variant="ghost" onClick={reset} disabled={!hasSaved || busy} className="ml-auto">
            {scope === 'mine' ? 'Use organisation default' : 'Reset to built-in default'}
          </Button>
        </div>
      </div>

      <div className="lg:sticky lg:top-0 lg:self-start">
        <ThemePreview />
      </div>
    </div>
  );
}

/**
 * Sample components so the effect of a draft is easy to judge. This card keeps
 * its glow on purpose, so you can see what the Glow setting does to cards.
 */
function ThemePreview() {
  return (
    <Card aria-label="Theme preview">
      <CardHeader>
        <CardTitle className="text-base">Preview</CardTitle>
        <p className="text-sm text-muted-foreground">A sample of how the app will look.</p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <p className="font-semibold">Acme ERP License</p>
          <p className="text-sm text-muted-foreground">
            Negotiation stage · <span className="text-primary underline">Alice Johnson</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge>Default</Badge>
          <Badge variant="success">Won</Badge>
          <Badge variant="warning">Due soon</Badge>
          <Badge variant="info">Qualified</Badge>
          <Badge variant="destructive">Lost</Badge>
        </div>
        <Input placeholder="Search people..." aria-label="Sample search field" />
        <div className="flex flex-wrap gap-2">
          <Button size="sm">Primary</Button>
          <Button size="sm" variant="outline">Outline</Button>
          <Button size="sm" variant="secondary">Secondary</Button>
          <Button size="sm" variant="destructive">Delete</Button>
        </div>
      </CardContent>
    </Card>
  );
}
