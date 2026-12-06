import { useCallback, useEffect, useState } from 'react';
import type { FilterParameterValues, FilterViewMode, ParameterValues } from 'structured-context-map-views';

/** A query parameter holding a map view parameter's value is `p.<name>=<JSON>`. */
const VALUE_PREFIX = 'p.';
/** A query parameter holding a filter view parameter's values is `fp.<name>=<JSON>`. */
const FILTER_VALUE_PREFIX = 'fp.';

type UrlState = {
  spaceName: string;
  mapViewId: string;
  focus: string;
  values: ParameterValues;
  filterValues: FilterParameterValues;
  filterMode: FilterViewMode | undefined;
  /** `undefined`: use definition default; `null`: reader explicitly chose None; `string`: chosen filter view. */
  filterView: string | null | undefined;
};

function readUrl(): UrlState {
  const params = new URLSearchParams(window.location.search);
  const values: Record<string, unknown> = {};
  const filterValues: Record<string, string[]> = {};
  for (const [key, raw] of params) {
    if (key.startsWith(VALUE_PREFIX)) {
      try {
        values[key.slice(VALUE_PREFIX.length)] = JSON.parse(raw);
      } catch {
        // A hand-edited value that isn't JSON is ignored; the parameter keeps its default.
      }
    } else if (key.startsWith(FILTER_VALUE_PREFIX)) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) filterValues[key.slice(FILTER_VALUE_PREFIX.length)] = parsed.map(String);
      } catch {
        // Ignore malformed filter parameter values.
      }
    }
  }
  const rawMode = params.get('fmode');
  const filterMode = rawMode === 'filter' || rawMode === 'highlight' ? rawMode : undefined;
  const rawView = params.get('fview');
  const filterView = rawView === null ? undefined : rawView === '' ? null : rawView;
  return {
    spaceName: params.get('space') ?? '',
    mapViewId: params.get('view') ?? '',
    focus: params.get('focus') ?? '',
    values,
    filterValues,
    filterMode,
    filterView,
  };
}

function writeUrl({ spaceName, mapViewId, focus, values, filterValues, filterMode, filterView }: UrlState) {
  const params = new URLSearchParams();
  if (spaceName) params.set('space', spaceName);
  if (mapViewId) params.set('view', mapViewId);
  if (focus) params.set('focus', focus);
  for (const [name, value] of Object.entries(values)) params.set(VALUE_PREFIX + name, JSON.stringify(value));
  for (const [name, list] of Object.entries(filterValues)) {
    if (list.length > 0) params.set(FILTER_VALUE_PREFIX + name, JSON.stringify(list));
  }
  if (filterMode) params.set('fmode', filterMode);
  if (filterView !== undefined) params.set('fview', filterView ?? '');
  const search = params.toString();
  window.history.replaceState(null, '', search ? `?${search}` : window.location.pathname);
}

/**
 * Mirrors the reader's choices in the query string, so a reload or a shared link restores them.
 * Map view parameters and filter view parameters are remembered per map view for the session in
 * separate namespaces so parameter names cannot collide.
 */
export function useUrlState() {
  const [initial] = useState(readUrl);
  const [spaceName, setSpaceNameState] = useState(initial.spaceName);
  const [mapViewId, setMapViewId] = useState(initial.mapViewId);
  const [valuesByView, setValuesByView] = useState<Record<string, ParameterValues>>(
    initial.mapViewId ? { [initial.mapViewId]: initial.values } : {},
  );
  const [filterValuesByView, setFilterValuesByView] = useState<Record<string, FilterParameterValues>>(
    initial.mapViewId ? { [initial.mapViewId]: initial.filterValues } : {},
  );
  const [filterModeByView, setFilterModeByView] = useState<Record<string, FilterViewMode>>(
    initial.mapViewId && initial.filterMode ? { [initial.mapViewId]: initial.filterMode } : {},
  );
  const [filterViewByView, setFilterViewByView] = useState<Record<string, string | null>>(
    initial.mapViewId && initial.filterView !== undefined ? { [initial.mapViewId]: initial.filterView } : {},
  );
  const [focus, setFocus] = useState(initial.focus);

  const values = valuesByView[mapViewId] ?? {};
  const filterValues = filterValuesByView[mapViewId] ?? {};
  const filterMode = filterModeByView[mapViewId];
  const filterView = filterViewByView[mapViewId];

  useEffect(
    () => writeUrl({ spaceName, mapViewId, focus, values, filterValues, filterMode, filterView }),
    [spaceName, mapViewId, focus, values, filterValues, filterMode, filterView],
  );

  const setSpaceName = useCallback((name: string) => {
    setSpaceNameState(name);
    setMapViewId('');
    setFocus('');
    setFilterValuesByView({});
    setFilterModeByView({});
    setFilterViewByView({});
  }, []);
  const setValue = useCallback(
    (name: string, value: unknown) =>
      setValuesByView((all) => ({ ...all, [mapViewId]: { ...all[mapViewId], [name]: value } })),
    [mapViewId],
  );
  const setFilterValue = useCallback(
    (name: string, next: string[]) =>
      setFilterValuesByView((all) => ({ ...all, [mapViewId]: { ...all[mapViewId], [name]: next } })),
    [mapViewId],
  );
  const setFilterMode = useCallback(
    (mode: FilterViewMode) => setFilterModeByView((all) => ({ ...all, [mapViewId]: mode })),
    [mapViewId],
  );
  const setFilterView = useCallback(
    (name: string | undefined) => {
      setFilterViewByView((all) => ({ ...all, [mapViewId]: name ?? null }));
      setFilterValuesByView((all) => ({ ...all, [mapViewId]: {} }));
    },
    [mapViewId],
  );

  return {
    spaceName,
    mapViewId,
    focus,
    values,
    filterValues,
    filterMode,
    filterView,
    setSpaceName,
    setMapViewId,
    setFocus,
    setValue,
    setFilterValue,
    setFilterMode,
    setFilterView,
  };
}
