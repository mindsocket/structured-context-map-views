/// <reference types="node" />
import {
  assembleSpaceGraph,
  type ReadSpaceResult,
  readSpace,
  resolveFilterViewParameters,
  type SpaceContext,
  type SpaceGraph,
  type SpaceNode,
} from 'structured-context/api';
import {
  type FilterViewMode,
  type FilterViewOptions,
  normalizeFilterParams,
  shouldSkipHighlight,
  sortedFilterViewNames,
} from '../core/definition';

export type LoadMapViewSpaceOptions = FilterViewOptions & {
  readResult?: ReadSpaceResult;
  /** Pre-assembled unfiltered graph from `readResult`, avoiding re-assembly on filter updates. */
  fullGraph?: SpaceGraph;
};

/**
 * Load or derive the space graph for a map view, applying an optional parameterised filter view
 * (in `filter` or `highlight` mode).
 */
export async function loadMapViewSpace(
  context: SpaceContext,
  options: LoadMapViewSpaceOptions = {},
): Promise<{
  schemaId: string | undefined;
  graph: SpaceGraph;
  highlighted?: ReadonlySet<SpaceNode['id']>;
  filterParameters?: ReturnType<typeof resolveFilterViewParameters>;
  availableFilterViews: string[];
}> {
  const readResult = options.readResult ?? (await readSpace(context));
  const fullGraph = options.fullGraph ?? (await assembleSpaceGraph(context, { readResult }));

  const mode: FilterViewMode = options.filterMode ?? 'filter';
  let filterParameters: ReturnType<typeof resolveFilterViewParameters> | undefined;
  let filterGraph: SpaceGraph | undefined;
  let skipHighlight = false;

  if (options.filterView) {
    filterParameters = resolveFilterViewParameters(context, options.filterView, fullGraph);
    const mutableParams = normalizeFilterParams(options.filterParams);
    skipHighlight = shouldSkipHighlight(mode, filterParameters, mutableParams);
    if (!skipHighlight) {
      filterGraph = await assembleSpaceGraph(context, {
        filter: options.filterView,
        ...(Object.keys(mutableParams).length > 0 ? { filterParams: mutableParams } : {}),
        readResult,
      });
    }
  }

  const graph = filterGraph && mode === 'filter' ? filterGraph : fullGraph;
  const highlighted =
    filterGraph && mode === 'highlight' && !skipHighlight
      ? (new Set(filterGraph.nodes.keys()) as ReadonlySet<SpaceNode['id']>)
      : undefined;

  return {
    schemaId: context.schema.$id,
    graph,
    ...(highlighted ? { highlighted } : {}),
    ...(filterParameters !== undefined ? { filterParameters } : {}),
    availableFilterViews: sortedFilterViewNames(context.views),
  };
}
