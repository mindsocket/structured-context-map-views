import { useEffect, useState } from 'react';
import { messageOf } from './api';
import { SOURCES_CHANGED_EVENT } from './sources-changed';

type Settled<T> = { key: string; revision: number; data?: T; error?: string };

type Fetched<T> = { data?: T; error?: string; loading: boolean };

/**
 * Loads `load(key)` whenever `key` or `revision` changes; `undefined` means nothing to load. Results are
 * kept with the key that produced them, so a stale result is never shown for a newer key while it loads.
 * A new revision of the same key keeps showing the last data until the reload settles, and keeps it
 * alongside the error if the reload fails, so a map view doesn't vanish while a file is mid-edit.
 */
export function useFetched<T>(
  key: string | undefined,
  load: (key: string) => Promise<T>,
  revision: number,
): Fetched<T> {
  const [settled, setSettled] = useState<Settled<T>>();

  // biome-ignore lint/correctness/useExhaustiveDependencies: `load` is a stable module function at every call site
  useEffect(() => {
    if (key === undefined) return;
    let current = true;
    load(key).then(
      (data) => current && setSettled({ key, revision, data }),
      (error) =>
        current &&
        setSettled((previous) => ({
          key,
          revision,
          data: previous?.key === key ? previous.data : undefined,
          error: messageOf(error),
        })),
    );
    return () => {
      current = false;
    };
  }, [key, revision]);

  if (key === undefined) return { loading: false };
  if (settled?.key !== key) return { loading: true };
  return { data: settled.data, error: settled.error, loading: settled.revision !== revision };
}

/** Counts the dev server's reports that a shown space's sources changed; pass it to `useFetched` to reload. */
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
