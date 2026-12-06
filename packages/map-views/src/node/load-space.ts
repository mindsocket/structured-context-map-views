/// <reference types="node" />
import {
  assembleSpaceGraph,
  buildSpaceGraph,
  type ReadSpaceResult,
  readSpace,
  resolveFilterViewParameters,
  type SpaceContext,
  type SpaceGraph,
  type SpaceNode,
} from 'structured-context/api';
import type { FilterViewMode } from '../core/definition';

type LoadMapViewSpaceOptions = {
  readResult?: ReadSpaceResult;
  /** Pre-assembled unfiltered graph from `readResult`, avoiding re-assembly on filter updates. */
  fullGraph?: SpaceGraph;
  /** Static region selection filter (from `selectionFilter(definition, values)`). */
  regionFilter?: string;
  filterView?: string;
  filterParams?: Readonly<Record<string, readonly string[]>>;
  /** Defaults to `'filter'`. */
  filterMode?: FilterViewMode;
};

/**
 * Load or derive the space graph for a map view, composing an optional region selection filter
 * with an optional parameterised filter view (in `filter` or `highlight` mode).
 */
export async function loadMapViewSpace(
  context: SpaceContext,
  options: LoadMapViewSpaceOptions = {},
): Promise<{
  graph: SpaceGraph;
  highlighted?: ReadonlySet<SpaceNode['id']>;
  filterParameters?: ReturnType<typeof resolveFilterViewParameters>;
  availableFilterViews: string[];
}> {
  const readResult = options.readResult ?? (await readSpace(context));
  const fullGraph = options.fullGraph ?? (await assembleSpaceGraph(context, { readResult }));

  const mode: FilterViewMode = options.filterMode ?? 'filter';
  let filterParameters: ReturnType<typeof resolveFilterViewParameters> | undefined;
  let filterIds: Set<SpaceNode['id']> | undefined;
  let skipHighlight = false;

  if (options.filterView) {
    filterParameters = resolveFilterViewParameters(context, options.filterView, fullGraph);
    const mutableParams: Record<string, string[]> = {};
    for (const [key, vals] of Object.entries(options.filterParams ?? {})) {
      if (vals.length > 0) mutableParams[key] = [...vals];
    }
    const hasSelectedParams = filterParameters.some((param) => (mutableParams[param.name]?.length ?? 0) > 0);
    // Highlighting everything before a parameter is chosen adds noise; wait until one is set.
    skipHighlight = mode === 'highlight' && filterParameters.length > 0 && !hasSelectedParams;
    if (!skipHighlight) {
      // Evaluate the filter view against the full space so SELECT ancestors/descendants can traverse
      // outside a region's static selection before intersecting.
      const filterGraph = await assembleSpaceGraph(context, {
        filter: options.filterView,
        ...(Object.keys(mutableParams).length > 0 ? { filterParams: mutableParams } : {}),
        readResult,
      });
      filterIds = new Set(filterGraph.nodes.keys());
    }
  }

  const regionGraph = options.regionFilter
    ? await assembleSpaceGraph(context, { filter: options.regionFilter, readResult })
    : fullGraph;

  const graph =
    filterIds && mode === 'filter'
      ? buildSpaceGraph(
          [...regionGraph.nodes.values()].filter((node) => filterIds.has(node.id)),
          regionGraph.hierarchy,
        )
      : regionGraph;

  const availableFilterViews = Object.keys(context.views).sort((a, b) => a.localeCompare(b));

  return {
    graph,
    ...(filterIds && mode === 'highlight' && !skipHighlight
      ? { highlighted: filterIds as ReadonlySet<SpaceNode['id']> }
      : {}),
    ...(filterParameters !== undefined ? { filterParameters } : {}),
    availableFilterViews,
  };
}
