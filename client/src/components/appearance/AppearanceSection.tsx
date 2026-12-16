import { useMemo } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { resolveTheme } from '@/lib/theme';
import { ThemePanel } from '@/components/appearance/ThemePanel';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * Appearance settings for the signed-in person (Settings > You). The look for
 * everyone else, the organisation default, is set under Settings > Organisation.
 */
export function AppearanceSection() {
  const { org, mine } = useTheme();
  const initial = useMemo(() => resolveTheme(org, mine), [org, mine]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Appearance</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose the colours, font, and layout style you like.
          </p>
        </div>
      </CardHeader>
      <CardContent>
        {/* Remount when the saved starting point changes (after saving, or once settings load), so the draft always starts from the latest values. */}
        <ThemePanel key={`mine-${JSON.stringify(initial)}`} scope="mine" initial={initial} />
      </CardContent>
    </Card>
  );
}