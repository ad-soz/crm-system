import { QueryClient } from '@tanstack/react-query';

/**
 * The one query client for the whole app. It lives here (rather than inside
 * App.tsx) so that code outside React, such as the menu warming up a page's
 * data when you point at it, can fill the same cache the pages read from.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
  },
});
