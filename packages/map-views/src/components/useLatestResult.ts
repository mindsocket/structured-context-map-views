import { type DependencyList, useEffect, useState } from 'react';

type Settled<T> = { deps: DependencyList; value?: T; error?: string };

/**
 * Runs `run` whenever `deps` change, and returns the value of the latest successful run and the error of
 * the latest run. The value stays while a newer run is pending or after one fails, so a map view doesn't
 * empty (and lose its scroll position) each time its inputs change. It is dropped when `run` is `undefined`
 * because there is nothing to run.
 */
export function useLatestResult<T>(
  run: (() => Promise<T>) | undefined,
  deps: DependencyList,
): { value?: T; error?: string; pending: boolean } {
  const [settled, setSettled] = useState<Settled<T>>();

  useEffect(
    () => {
      if (!run) {
        setSettled(undefined);
        return;
      }
      let current = true;
      run().then(
        (value) => current && setSettled({ deps, value }),
        (err: unknown) =>
          current &&
          setSettled((previous) => ({
            deps,
            value: previous?.value,
            error: err instanceof Error ? err.message : String(err),
          })),
      );
      return () => {
        current = false;
      };
    },
    // biome-ignore lint/correctness/useExhaustiveDependencies: callers pass `run`'s inputs as `deps`
    deps,
  );

  if (!run) return { pending: false };
  const pending =
    !settled || settled.deps.length !== deps.length || settled.deps.some((dep, i) => !Object.is(dep, deps[i]));
  return { value: settled?.value, error: settled?.error, pending };
}
