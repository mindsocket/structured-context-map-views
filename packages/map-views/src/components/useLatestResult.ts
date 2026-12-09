import { type DependencyList, useEffect, useState } from 'react';

type Settled<T> = { value?: T; error?: string };

/**
 * Runs `run` whenever `deps` change, and returns the outcome of the latest run that has settled. While a
 * newer run is pending, that outcome belongs to earlier `deps`: keeping it, rather than showing nothing,
 * stops a map view collapsing (and losing its scroll position) each time its graph or filter changes.
 * `run` is `undefined` when there is nothing to evaluate.
 */
export function useLatestResult<T>(
  run: (() => Promise<T>) | undefined,
  deps: DependencyList,
): { value?: T; error?: string } {
  const [settled, setSettled] = useState<Settled<T>>();

  useEffect(
    () => {
      if (!run) return;
      let current = true;
      run().then(
        (value) => current && setSettled({ value }),
        (err: unknown) => current && setSettled({ error: err instanceof Error ? err.message : String(err) }),
      );
      return () => {
        current = false;
      };
    },
    // biome-ignore lint/correctness/useExhaustiveDependencies: callers pass `run`'s inputs as `deps`
    deps,
  );

  return { value: settled?.value, error: settled?.error };
}
