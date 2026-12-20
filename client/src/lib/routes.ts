import { lazyPage } from '@/lib/lazyPage';
import { queryClient } from '@/lib/queryClient';
import {
  allCompaniesQuery,
  companiesQuery,
  contactsQuery,
  dashboardQuery,
  dealsQuery,
  hierarchiesQuery,
  peopleQuery,
  referenceListQuery,
  tasksQuery,
} from '@/hooks/queries';

/**
 * Every page except the sign-in page and the Dashboard (the first thing most
 * people see) is downloaded only when it is first needed, so the app starts
 * much faster. Pages people are likely to open next are fetched in the
 * background (see `warmUpPages` and `prefetchRoute`), so that opening one
 * feels instant.
 */
export const Pages = {
  People: lazyPage(() => import('@/pages/People')),
  PersonDetail: lazyPage(() => import('@/pages/PersonDetail')),
  Companies: lazyPage(() => import('@/pages/Companies')),
  CompanyDetail: lazyPage(() => import('@/pages/CompanyDetail')),
  Deals: lazyPage(() => import('@/pages/Deals')),
  DealDetail: lazyPage(() => import('@/pages/DealDetail')),
  Reports: lazyPage(() => import('@/pages/Reports')),
  Tasks: lazyPage(() => import('@/pages/Tasks')),
  Contacts: lazyPage(() => import('@/pages/Contacts')),
  Hierarchies: lazyPage(() => import('@/pages/Hierarchies')),
  HierarchyDetail: lazyPage(() => import('@/pages/HierarchyDetail')),
  Analyse: lazyPage(() => import('@/pages/Analyse')),
  Account: lazyPage(() => import('@/pages/Account')),
  ReferenceData: lazyPage(() => import('@/pages/ReferenceData')),
  // The data-model diagram brings its own large library, and only administrators use it.
  DataModel: lazyPage(() => import('@/pages/DataModel')),
  SettingsLayout: lazyPage(() => import('@/components/settings/SettingsLayout').then((m) => ({ default: m.SettingsLayout }))),
  MyDetails: lazyPage(() => import('@/components/settings/MyDetailsSection').then((m) => ({ default: m.MyDetailsSection }))),
  Appearance: lazyPage(() => import('@/components/appearance/AppearanceSection').then((m) => ({ default: m.AppearanceSection }))),
  Navigation: lazyPage(() => import('@/components/settings/NavigationSection').then((m) => ({ default: m.NavigationSection }))),
  Users: lazyPage(() => import('@/components/users/UsersSection').then((m) => ({ default: m.UsersSection }))),
  RoleProfiles: lazyPage(() => import('@/components/users/RoleProfilesSection').then((m) => ({ default: m.RoleProfilesSection }))),
  Backups: lazyPage(() => import('@/components/backups/BackupsSection').then((m) => ({ default: m.BackupsSection }))),
  Audit: lazyPage(() => import('@/components/audit/AuditSection').then((m) => ({ default: m.AuditSection }))),
  StageRules: lazyPage(() => import('@/components/settings/StageRulesSection').then((m) => ({ default: m.StageRulesSection }))),
  TestData: lazyPage(() => import('@/components/settings/TestDataSection').then((m) => ({ default: m.TestDataSection }))),
};

/** Fill the shared cache with a page's first request, if it is not already fresh. Failures are ignored: the page asks again. */
const warm = (query: Parameters<typeof queryClient.prefetchQuery>[0]) => {
  void queryClient.prefetchQuery(query);
};

/**
 * Get a menu item's page ready before it is opened: its code, and the data it
 * asks for first. Called when the pointer rests on the item, it gets keyboard
 * focus, or a finger touches it, which is usually a moment before the click.
 * It asks for exactly what the page asks for (same definitions as the page's
 * own hooks), so the page finds the answer already in the cache. It only warms
 * what the person is allowed to see.
 * `key` is the menu item's key (see components/navItems.ts).
 */
export function prefetchRoute(key: string, can: (permission: string) => boolean): void {
  switch (key) {
    case 'dashboard':
      warm(dashboardQuery());
      break;
    case 'people':
      Pages.People.preload();
      warm(peopleQuery({ page: 1 }));
      warm(allCompaniesQuery());
      break;
    case 'companies':
      Pages.Companies.preload();
      warm(companiesQuery({ page: 1 }));
      break;
    case 'deals':
      Pages.Deals.preload();
      warm(dealsQuery({ limit: 500 }));
      warm(referenceListQuery('deal-stages'));
      break;
    case 'tasks':
      Pages.Tasks.preload();
      warm(tasksQuery({}));
      warm(referenceListQuery('task-statuses'));
      // The Tasks page lists open deals beside the tasks, but only for people who can see deals.
      if (can('deals.view')) warm(dealsQuery({ limit: 500 }));
      break;
    case 'contacts':
      Pages.Contacts.preload();
      warm(contactsQuery({}));
      warm(referenceListQuery('contact-types'));
      break;
    case 'hierarchies':
      Pages.Hierarchies.preload();
      warm(hierarchiesQuery({}));
      warm(referenceListQuery('hierarchy-types'));
      warm(referenceListQuery('hierarchy-subtypes'));
      break;
    case 'reports':
      // The report is deliberately re-read every time it opens (so it never shows stale figures), so only its code is warmed.
      Pages.Reports.preload();
      break;
    case 'settings':
      Pages.SettingsLayout.preload();
      Pages.MyDetails.preload();
      break;
    default:
      break;
  }
}

/** The pages people open most, and the pages they reach by clicking through from them. */
const COMMON_PAGES = [
  Pages.People,
  Pages.Deals,
  Pages.Companies,
  Pages.Tasks,
  Pages.Contacts,
  Pages.DealDetail,
  Pages.PersonDetail,
  Pages.CompanyDetail,
  Pages.Reports,
  Pages.Analyse,
];

/**
 * Once the first screen is up and the browser has nothing better to do, fetch the
 * code for the common pages one at a time, so opening them later has no wait. It
 * is skipped for people who have asked their browser to save data. Returns a
 * function that cancels any warming still to come.
 */
export function warmUpPages(): () => void {
  const saveData = (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData) return () => {};

  let index = 0;
  let handle: number | undefined;
  let cancelled = false;
  // Safari has no requestIdleCallback; a short timer does the job there.
  const hasIdleCallback = typeof window.requestIdleCallback === 'function';
  const idle = (fn: () => void) => {
    handle = hasIdleCallback ? window.requestIdleCallback(fn, { timeout: 4000 }) : window.setTimeout(fn, 2000);
  };
  const next = () => {
    if (cancelled || index >= COMMON_PAGES.length) return;
    COMMON_PAGES[index++].preload();
    idle(next);
  };
  idle(next);

  return () => {
    cancelled = true;
    if (handle === undefined) return;
    if (hasIdleCallback) window.cancelIdleCallback(handle);
    else window.clearTimeout(handle);
  };
}
