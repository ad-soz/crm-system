import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { api, getApiErrorMessage } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { DEFAULT_ORG_NAME, orderNavItems, setNavigation, useNavOrder, useOrgName } from '@/lib/navigation';
import { NAV_ITEMS } from '@/components/navItems';
import { OrganisationAppearanceCard } from '@/components/appearance/OrganisationAppearanceCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Notice } from '@/components/ui/notice';

export const MAX_ORG_NAME = 60;

type Saved = { name: string; navOrder: string[] };

/**
 * Settings > Organisation > Navigation. What an administrator sets for everyone:
 * the name shown at the top, the default look, and the order of the menu items.
 */
export function NavigationSection() {
  return (
    <div className="space-y-6">
      <NameCard />
      <OrganisationAppearanceCard />
      <MenuOrderCard />
    </div>
  );
}

// ---- Name ----

function NameCard() {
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
      const res = await api.put<Saved>('/branding', { name });
      setNavigation(res.data);
      toast(message);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card role="region" aria-label="Organisation name">
      <CardHeader>
        <CardTitle>Name</CardTitle>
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
            if (!problem && dirty) save(clean, 'Name saved');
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

// ---- Menu order ----

function MenuOrderCard() {
  const saved = useNavOrder();
  const savedKeys = orderNavItems(NAV_ITEMS, saved).map((i) => i.key);
  // Remount when the saved order changes, so the list always starts from what is saved.
  return <OrderForm key={`${saved.length > 0}:${savedKeys.join(',')}`} savedKeys={savedKeys} isDefault={saved.length === 0} />;
}

type Direction = 'up' | 'down';

function OrderForm({ savedKeys, isDefault }: { savedKeys: string[]; isDefault: boolean }) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<string[]>(savedKeys);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  // Moving an item re-creates its buttons' position; put the keyboard focus back on the one that was used.
  const buttons = useRef(new Map<string, HTMLButtonElement | null>());
  const refocus = useRef<{ key: string; direction: Direction } | null>(null);
  useEffect(() => {
    const target = refocus.current;
    if (!target) return;
    refocus.current = null;
    const wanted = buttons.current.get(`${target.key}:${target.direction}`);
    const other = buttons.current.get(`${target.key}:${target.direction === 'up' ? 'down' : 'up'}`);
    // At the top or bottom the button just used is switched off, so use the other one.
    (wanted && !wanted.disabled ? wanted : other)?.focus();
  }, [draft]);

  const dirty = draft.join(',') !== savedKeys.join(',');
  const label = (key: string) => NAV_ITEMS.find((i) => i.key === key)?.label ?? key;

  const move = (index: number, direction: Direction) => {
    const to = direction === 'up' ? index - 1 : index + 1;
    if (to < 0 || to >= draft.length) return;
    const next = [...draft];
    [next[index], next[to]] = [next[to], next[index]];
    refocus.current = { key: draft[index], direction };
    setError(null);
    setDraft(next);
    setAnnouncement(`${label(draft[index])} moved to position ${to + 1} of ${draft.length}`);
  };

  const save = async (navOrder: string[], message: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.put<Saved>('/branding', { navOrder });
      setNavigation(res.data);
      toast(message);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card role="region" aria-label="Menu order">
      <CardHeader>
        <CardTitle>Menu order</CardTitle>
        <CardDescription>
          The order of the items in the left-hand menu, for everyone. People still only see the items they have access to.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ol aria-label="Menu order" className="max-w-md space-y-2">
          {draft.map((key, index) => {
            const item = NAV_ITEMS.find((i) => i.key === key);
            if (!item) return null;
            const Icon = item.icon;
            return (
              <li key={key}>
                <Card flat className="flex items-center gap-3 p-2 pl-3">
                  <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="flex-1 text-sm font-medium">{item.label}</span>
                  <Button
                    ref={(el) => void buttons.current.set(`${key}:up`, el)}
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8"
                    aria-label={`Move ${item.label} up`}
                    disabled={index === 0 || busy}
                    onClick={() => move(index, 'up')}
                  >
                    <ChevronUp className="h-4 w-4" aria-hidden />
                  </Button>
                  <Button
                    ref={(el) => void buttons.current.set(`${key}:down`, el)}
                    type="button"
                    size="icon"
                    variant="outline"
                    className="h-8 w-8"
                    aria-label={`Move ${item.label} down`}
                    disabled={index === draft.length - 1 || busy}
                    onClick={() => move(index, 'down')}
                  >
                    <ChevronDown className="h-4 w-4" aria-hidden />
                  </Button>
                </Card>
              </li>
            );
          })}
        </ol>

        <p role="status" className="sr-only">
          {announcement}
        </p>

        {error && (
          <Notice tone="error" role="alert" className="max-w-md">
            {error}
          </Notice>
        )}

        <div className="flex max-w-md flex-wrap gap-2">
          <Button onClick={() => save(draft, 'Menu order saved')} disabled={!dirty || busy}>
            {busy ? 'Saving...' : 'Save'}
          </Button>
          <Button variant="outline" onClick={() => setDraft(savedKeys)} disabled={!dirty || busy}>
            Discard changes
          </Button>
          <Button
            variant="ghost"
            className="ml-auto"
            onClick={() => save([], 'Back to the default order')}
            disabled={isDefault || busy}
          >
            Use default order
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
