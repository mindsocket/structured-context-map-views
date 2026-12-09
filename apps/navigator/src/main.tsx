import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'structured-context-map-views/styles.css';
import { App } from './App';
import { SOURCES_CHANGED_EVENT } from './sources-changed';
import './navigator.css';

// Data changes only when the dev server reports that sources changed, and a failed fetch shows its error.
// Nothing off screen is cached: a space switched back to loads afresh, so the map view's kept filter results
// never belong to the space shown before it.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: Number.POSITIVE_INFINITY, gcTime: 0, refetchOnWindowFocus: false, retry: false },
  },
});
// Refetching keeps the data already shown until the new data arrives, so nothing unmounts.
import.meta.hot?.on(SOURCES_CHANGED_EVENT, () => queryClient.invalidateQueries());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
