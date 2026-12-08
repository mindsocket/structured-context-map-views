import { useEffect, useMemo, useState } from 'react';
import { applyFilter, resolveFilterViewParameters, type SpaceGraph, type SpaceNode } from 'structured-context/browser';
import {
  type FilterParameterValues,
  type FilterViewMode,
  type FilterViewOptions,
  type MapViewDefinition,
  normalizeFilterParams,
  resolveFilterViewSelection,
  shouldSkipHighlight,
  sortedFilterViewNames,
} from '../core/definition';

type FilterViews = NonNullable<Parameters<typeof applyFilter>[2]>['views'];

export type EvaluatedFilterView = {
  graph: SpaceGraph;
  highlighted?: ReadonlySet<SpaceNode['id']>;
  filterParameters: ReturnType<typeof resolveFilterViewParameters>;
};

export type FilterViewSelection = {
  view?: string | null;
  mode?: FilterViewMode;
  values?: FilterParameterValues;
};

export type FilterViewState = {
  /** Filtered graph (or full graph in highlight mode / when no filter view is active); `undefined` while filter-mode evaluation is pending or failed, or before `graph` is loaded. */
  graph: SpaceGraph | undefined;
  /** Highlighted node ids when highlight mode has evaluated; `undefined` otherwise (including before any parameter is chosen). */
  highlighted?: ReadonlySet<SpaceNode['id']>;
  /** Resolved parameter specs and choices for the active filter view. */
  parameters: ReturnType<typeof resolveFilterViewParameters>;
  /** Sorted names of filter views available on the space and its schema. */
  availableViews: string[];
  /** Filter view name to show in the selector (definition default unless overridden). */
  requestedView: string | undefined;
  /** Validated active filter view name, or `undefined` if none or missing. */
  activeView: string | undefined;
  /** Requested filter view name when not defined in the space or its schema. */
  missingView: string | undefined;
  /** Effective mode (host choice, definition default, or `'filter'`). */
  mode: FilterViewMode;
  /** Error message if filter evaluation failed. */
  error?: string;
};

export async function evaluateFilterView(
  graph: SpaceGraph,
  views: FilterViews,
  options: FilterViewOptions = {},
): Promise<EvaluatedFilterView> {
  if (!options.filterView) return { graph, filterParameters: [] };

  const mode: FilterViewMode = options.filterMode ?? 'filter';
  const filterParameters = resolveFilterViewParameters({ views }, options.filterView, graph);
  const mutableParams = normalizeFilterParams(options.filterParams);
  if (shouldSkipHighlight(mode, filterParameters, mutableParams)) {
    return { graph, filterParameters };
  }

  const filterGraph = await applyFilter(graph, options.filterView, {
    views,
    ...(Object.keys(mutableParams).length > 0 ? { params: mutableParams } : {}),
  });

  if (mode === 'highlight') {
    return { graph, highlighted: new Set(filterGraph.nodes.keys()), filterParameters };
  }
  return { graph: filterGraph, filterParameters };
}

type AsyncResult = {
  graph: SpaceGraph;
  views: FilterViews;
  filterView: string;
  paramsKey: string;
  mode: FilterViewMode;
  result?: SpaceGraph;
  highlighted?: ReadonlySet<SpaceNode['id']>;
  error?: string;
};

/**
 * Resolve and evaluate a space's interactive filter view in the browser. Pass the unfiltered
 * `graph`; hosts own the saved selection in their own state (URL, React state, view state).
 */
export function useFilterView(
  graph: SpaceGraph | undefined,
  views: FilterViews,
  definition: MapViewDefinition | undefined,
  saved: FilterViewSelection = {},
): FilterViewState {
  const [state, setState] = useState<AsyncResult>();

  const availableViews = useMemo(() => (graph ? sortedFilterViewNames(views) : []), [graph, views]);
  const {
    requested: requestedView,
    active: activeView,
    missing: missingView,
    mode,
  } = resolveFilterViewSelection(definition, graph ? availableViews : undefined, {
    view: saved.view,
    mode: saved.mode,
  });

  const parameters = useMemo(
    () => (graph && activeView ? resolveFilterViewParameters({ views }, activeView, graph) : []),
    [graph, activeView, views],
  );

  const normalizedParams = normalizeFilterParams(saved.values);
  const paramsKey = JSON.stringify(normalizedParams);
  const skip = !graph || !activeView || shouldSkipHighlight(mode, parameters, normalizedParams);

  useEffect(() => {
    if (skip || !graph || !activeView) return;
    let cancelled = false;
    const filterParams = JSON.parse(paramsKey) as Record<string, string[]>;
    evaluateFilterView(graph, views, { filterView: activeView, filterParams, filterMode: mode })
      .then((evaluated) => {
        if (!cancelled) {
          setState({
            graph,
            views,
            filterView: activeView,
            paramsKey,
            mode,
            result: evaluated.graph,
            highlighted: evaluated.highlighted,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          setState({
            graph,
            views,
            filterView: activeView,
            paramsKey,
            mode,
            error: `Failed to apply filter view "${activeView}": ${message}`,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [skip, graph, views, activeView, paramsKey, mode]);

  const base = { parameters, availableViews, requestedView, activeView, missingView, mode };
  if (skip) return { ...base, graph };
  if (
    state &&
    state.graph === graph &&
    state.views === views &&
    state.filterView === activeView &&
    state.paramsKey === paramsKey &&
    state.mode === mode
  ) {
    return {
      ...base,
      graph:
        state.error && mode === 'filter' ? undefined : (state.result ?? (mode === 'highlight' ? graph : undefined)),
      highlighted: state.highlighted,
      error: state.error,
    };
  }
  return { ...base, graph: mode === 'highlight' ? graph : undefined };
}
