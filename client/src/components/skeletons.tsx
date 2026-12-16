import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/*
 * Placeholders shaped like the page that is loading, used instead of a small
 * centred spinner. When the data arrives, the real content takes the same
 * place, so nothing jumps. They fade in after a fifth of a second (see
 * .skeleton-in in index.css), so a page that loads quickly shows no flash at all.
 * Screen readers hear "Loading...".
 */

/** One grey block standing in for text, a button or a picture. */
export function Bone({ className }: { className?: string }) {
  return <div aria-hidden className={cn('rounded-md bg-muted motion-safe:animate-pulse', className)} />;
}

function Placeholder({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn('skeleton-in', className)}>
      <span className="sr-only">Loading...</span>
      {children}
    </div>
  );
}

/** A table: a header row and some rows, in a panel like the real table. */
export function TableSkeleton({ rows = 6, columns = 4 }: { rows?: number; columns?: number }) {
  const widths = ['w-2/3', 'w-1/2', 'w-3/4', 'w-1/3', 'w-2/5', 'w-1/2'];
  return (
    <Placeholder>
      <Card flat className="overflow-hidden">
        <div className="grid gap-4 border-b px-4 py-3" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {Array.from({ length: columns }, (_, c) => (
            <Bone key={c} className="h-3 w-1/2" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div
            key={r}
            className="grid gap-4 border-b px-4 py-3.5 last:border-b-0"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }, (_, c) => (
              <Bone key={c} className={cn('h-4', widths[(r + c) % widths.length])} />
            ))}
          </div>
        ))}
      </Card>
    </Placeholder>
  );
}

/** A list of entries with an icon and two lines each, like the Contacts list. */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Placeholder>
      <Card>
        <div className="space-y-4 p-6">
          {Array.from({ length: rows }, (_, r) => (
            <div key={r} className="flex items-start gap-3 border-b pb-4 last:border-b-0 last:pb-0">
              <Bone className="h-5 w-5 shrink-0 rounded-full" />
              <div className="flex-1 space-y-2">
                <Bone className={cn('h-4', r % 2 ? 'w-1/2' : 'w-2/3')} />
                <Bone className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </Placeholder>
  );
}

/** The deals board: columns of cards. */
export function BoardSkeleton({ columns = 5 }: { columns?: number }) {
  return (
    <Placeholder className="-m-4 flex gap-4 overflow-x-hidden p-4">
      {Array.from({ length: columns }, (_, c) => (
        <Card key={c} className="flex w-72 flex-shrink-0 flex-col bg-muted/20">
          <div className="flex items-center justify-between border-b px-3 py-2">
            <Bone className="h-4 w-20" />
            <Bone className="h-3 w-4" />
          </div>
          <div className="min-h-[120px] flex-1 space-y-2 p-2">
            {Array.from({ length: c % 2 ? 2 : 3 }, (_, i) => (
              <Card flat key={i} className="space-y-2 bg-background p-3">
                <Bone className="h-4 w-3/4" />
                <Bone className="h-4 w-1/3" />
                <Bone className="h-3 w-1/2" />
              </Card>
            ))}
          </div>
          <div className="border-t px-3 py-2">
            <Bone className="h-3 w-24" />
          </div>
        </Card>
      ))}
    </Placeholder>
  );
}

/** The Dashboard: a row of figure cards, then two panels. */
export function DashboardSkeleton() {
  return (
    <Placeholder>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Card key={i} className="space-y-3 p-6">
            <Bone className="h-3 w-1/2" />
            <Bone className="h-7 w-2/3" />
          </Card>
        ))}
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          <Card key={i} className="space-y-4 p-6">
            <Bone className="h-5 w-1/3" />
            {Array.from({ length: 4 }, (_, j) => (
              <div key={j} className="space-y-2">
                <Bone className="h-3 w-full" />
                <Bone className="h-2 w-5/6" />
              </div>
            ))}
          </Card>
        ))}
      </div>
    </Placeholder>
  );
}

/** A record's own page (a person, company or deal): back link, title, and a few panels. */
export function DetailSkeleton() {
  return (
    <Placeholder>
      <Bone className="mb-4 h-8 w-20" />
      <div className="mb-6 space-y-2">
        <Bone className="h-7 w-64 max-w-full" />
        <Bone className="h-4 w-32" />
      </div>
      {Array.from({ length: 2 }, (_, i) => (
        <Card key={i} className="mb-6 space-y-3 p-6">
          <Bone className="h-5 w-32" />
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, j) => (
              <Bone key={j} className="h-4 w-3/4" />
            ))}
          </div>
        </Card>
      ))}
    </Placeholder>
  );
}
