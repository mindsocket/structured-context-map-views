import { useEffect, useState } from 'react';

/**
 * Retain the last defined `value` for the current `scope` across temporary reloads (when `value`
 * drops to `undefined`), clearing when `scope` changes, `scope` is `undefined`, or `clear` is true.
 *
 * Used by hosts to keep filter parameter dropdowns and the active map view mounted while a new
 * filtered space loads for the same space and map view.
 */
export function useStickyValue<T>(scope: string | undefined, value: T | undefined, clear = false): T | undefined {
  const [cached, setCached] = useState<{ scope: string; value: T }>();

  useEffect(() => {
    if (clear) {
      setCached(undefined);
    } else if (scope !== undefined && value !== undefined) {
      setCached({ scope, value });
    }
  }, [scope, value, clear]);

  if (clear || scope === undefined) return undefined;
  if (value !== undefined) return value;
  return cached?.scope === scope ? cached.value : undefined;
}
