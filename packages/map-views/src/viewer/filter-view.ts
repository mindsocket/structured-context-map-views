import { applyFilter, resolveFilterViewParameters, type SpaceGraph, type SpaceNode } from 'structured-context/browser';
import {
  type FilterViewMode,
  type FilterViewOptions,
  normalizeFilterParams,
  shouldSkipHighlight,
} from '../core/definition';

type FilterViews = NonNullable<Parameters<typeof applyFilter>[2]>['views'];

export type EvaluatedFilterView = {
  graph: SpaceGraph;
  highlighted?: ReadonlySet<SpaceNode['id']>;
  filterParameters: ReturnType<typeof resolveFilterViewParameters>;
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
