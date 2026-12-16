import { useMemo } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { resolveTheme } from '@/lib/theme';
import { ThemePanel } from '@/components/appearance/ThemePanel';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * The organisation default look (Settings > Organisation > Navigation). Used by
 * everyone who has not chosen their own, and by the sign-in page. Each person can
 * still set their own under Settings > Appearance.
 */
export function OrganisationAppearanceCard() {
  const { org } = useTheme();
  const initial = useMemo(() => resolveTheme(org), [org]);

  return (
    <Card role="region" aria-label="Organisation appearance">
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          The default look for everyone who has not chosen their own, including the sign-in page. While you edit, the app shows your draft.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* Remount when the saved starting point changes, so the draft always starts from the latest values. */}
        <ThemePanel key={`org-${JSON.stringify(initial)}`} scope="org" initial={initial} showHeading={false} />
      </CardContent>
    </Card>
  );
}