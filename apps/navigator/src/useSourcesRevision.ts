import { useEffect, useState } from 'react';
import { SOURCES_CHANGED_EVENT } from './sources-changed';

/** Counts the dev server's reports that a shown space's sources changed, so fetches that depend on it run again. */
export function useSourcesRevision(): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const hot = import.meta.hot;
    if (!hot) return;
    const next = () => setRevision((r) => r + 1);
    hot.on(SOURCES_CHANGED_EVENT, next);
    return () => hot.off(SOURCES_CHANGED_EVENT, next);
  }, []);
  return revision;
}
