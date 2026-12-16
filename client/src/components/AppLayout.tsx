import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { GlobalSearch } from '@/components/GlobalSearch';
import { DeferredLoading } from '@/components/states';
import { RouteErrorBoundary } from '@/components/RouteErrorBoundary';
import { prefetchRoute } from '@/lib/routes';
import { NAV_ITEMS } from '@/components/navItems';
import { orderNavItems, useNavOrder, useOrgName } from '@/lib/navigation';

export function AppLayout() {
  const { can } = usePermissions();
  const orgName = useOrgName();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // The page area is one scrolling box that stays put between pages, so without this a new page opens
  // part-way down wherever the last one was scrolled to. Only a change of page resets it, not a change of filter.
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [pathname]);
  const navOrder = useNavOrder();
  const visibleItems = orderNavItems(NAV_ITEMS.filter((item) => !item.permission || can(item.permission)), navOrder);
  // Get a page ready as soon as the pointer rests on its menu item, it gets focus, or a finger touches it:
  // usually a moment before the click, so the page opens with its code and data already in hand.
  const warm = (key: string) => prefetchRoute(key, can);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 flex-col border-r bg-muted/20 md:flex">
        <div className="flex h-14 items-center border-b px-6 font-semibold">{orgName}</div>
        <nav className="flex-1 space-y-1 p-3">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onPointerEnter={() => warm(item.key)}
              onFocus={() => warm(item.key)}
              onTouchStart={() => warm(item.key)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors touch:py-2.5',
                  isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Mobile menu overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/30 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile sidebar */}
      <aside
        className={cn(
          'fixed left-0 top-0 z-50 h-screen w-60 flex-col border-r bg-background transition-transform md:hidden',
          mobileMenuOpen ? 'flex translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-14 items-center justify-between border-b px-6 font-semibold">
          {orgName}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(false)}
            className="h-6 w-6"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              onPointerEnter={() => warm(item.key)}
              onFocus={() => warm(item.key)}
              onTouchStart={() => warm(item.key)}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors touch:py-2.5',
                  isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )
              }
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center gap-4 border-b px-4 md:px-6">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden"
            aria-label="Toggle menu"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <div className="flex-1">
            <GlobalSearch />
          </div>
        </header>
        <main ref={mainRef} className="flex-1 overflow-y-auto p-4 md:p-6">
          {/* The menu and header stay on screen while a page's code arrives; the spinner only shows if it takes a moment. */}
          <RouteErrorBoundary resetKey={pathname}>
            <Suspense fallback={<DeferredLoading />}>
              <Outlet />
            </Suspense>
          </RouteErrorBoundary>
        </main>
      </div>
    </div>
  );
}
