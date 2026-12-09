import { type DependencyList, useEffect, useState } from 'react';

type Settled<T> = { scope: unknown; deps: DependencyList; value?: T; error?: string };

/**
 * Runs `run` whenever `deps` change, and returns the value of the latest successful run and the error of
 * the latest run. The value stays while a newer run is pending or after one fails, so a map view doesn't
 * empty (and lose its scroll position) each time its inputs change. It is dropped when `scope` changes,
 * such as when the host shows another space, and when `run` is `undefined` because there is nothing to run.
 */
export function useLatestResult<T>(
  run: (() => Promise<T>) | undefined,
  deps: DependencyList,
  scope?: unknown,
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
        (value) => current && setSettled({ scope, deps, value }),
        (err: unknown) =>
          current &&
          setSettled((previous) => ({
            scope,
            deps,
            value: previous && Object.is(previous.scope, scope) ? previous.value : undefined,
            error: err instanceof Error ? err.message : String(err),
          })),
      );
      return () => {
        current = false;
      };
    },
    // biome-ignore lint/correctness/useExhaustiveDependencies: callers pass `run`'s inputs, and `scope`, as `deps`
    deps,
  );

  if (!run) return { pending: false };
  const kept = settled && Object.is(settled.scope, scope) ? settled : undefined;
  const pending = !kept || kept.deps.length !== deps.length || kept.deps.some((dep, i) => !Object.is(dep, deps[i]));
  return { value: kept?.value, error: kept?.error, pending };
}
