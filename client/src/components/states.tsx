import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}

/**
 * A spinner that only appears if the wait is long enough to notice. A page that
 * arrives in a blink then shows no flash of "Loading...", which reads as a jolt.
 */
export function DeferredLoading({ delay = 250 }: { delay?: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);
  return show ? <LoadingState /> : null;
}

export function ErrorState({ message = 'Something went wrong' }: { message?: string }) {
  return (
    <Notice tone="error" className="p-4">
      {message}
    </Notice>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card flat dashed className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <p className="font-medium">{title}</p>
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  // The same on every page, whatever it shows beside the title: the title is always at the top, and the
  // header keeps room for a subtitle, so the title and the content below it start in the same place on
  // every screen (and for every person, whether or not they have the buttons). The buttons sit in a row
  // as tall as the title line, so they line up with it without pushing it around.
  return (
    <div className="mb-6 flex min-h-[3.25rem] flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {/* On a phone the buttons may take two lines; from small screens up they sit in one row level with the title. */}
      {action && <div className="flex min-h-8 max-w-full items-center [&>*]:flex-wrap sm:h-8 sm:shrink-0">{action}</div>}
    </div>
  );
}
