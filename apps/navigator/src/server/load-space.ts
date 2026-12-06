import {
  assembleSpaceGraph,
  type Config,
  createSpaceContext,
  exportSpaceGraph,
  readSpace,
  resolveFilterViewParameters,
} from 'structured-context/api';
import type { FilterParameterSpec, FilterViewMode } from 'structured-context-map-views';
import type { SpaceResponse } from '../space-response';

export type LoadSpaceOptions = {
  /** Static region selection filter (`region.select.filter`). */
  filter?: string;
  /** Map-view-level filter view name (`definition.filterView.name`). */
  filterView?: string;
  /** Parameter values for `filterView`. */
  filterParams?: Record<string, string[]>;
  /** How `filterView` is applied (`'filter'` narrows; `'highlight'` marks matches). */
  filterMode?: FilterViewMode;
};

/**
 * Load a space on one read, composing an optional region selection filter with an optional
 * parameterised filter view (in `filter` or `highlight` mode).
 */
export async function loadSpace(
  spaceName: string,
  config: Config,
  options: LoadSpaceOptions = {},
): Promise<SpaceResponse> {
  const context = createSpaceContext(spaceName, config);
  const readResult = await readSpace(context);
  const fullGraph = await assembleSpaceGraph(context, { readResult });

  const mode: FilterViewMode = options.filterMode ?? 'filter';
  let filterParameters: FilterParameterSpec[] | undefined;
  let filterIds: Set<string> | undefined;
  let skipHighlight = false;

  if (options.filterView) {
    filterParameters = resolveFilterViewParameters(context, options.filterView, fullGraph);
    // Prune saved parameter names that were removed from the view, and values whose nodes/fields no longer exist.
    const prunedParams: Record<string, string[]> = {};
    for (const param of filterParameters) {
      const validValues = new Set(param.options.map((opt) => opt.value));
      const kept = (options.filterParams?.[param.name] ?? []).filter((val) => validValues.has(val));
      if (kept.length > 0) {
        prunedParams[param.name] = kept;
      }
    }

    // In highlight mode, leave the map unhighlighted until at least one declared parameter is set.
    skipHighlight = mode === 'highlight' && filterParameters.length > 0 && Object.keys(prunedParams).length === 0;
    if (!skipHighlight) {
      // Evaluate the filter view against the full space so SELECT ancestors/descendants can traverse
      // outside a region's static selection before intersecting.
      const filterGraph = await assembleSpaceGraph(context, {
        filter: options.filterView,
        filterParams: prunedParams,
        readResult,
      });
      filterIds = new Set(filterGraph.nodes.keys());
    }
  }

  const regionGraph = options.filter
    ? await assembleSpaceGraph(context, { filter: options.filter, readResult })
    : fullGraph;

  const shownNodes =
    filterIds && mode === 'filter'
      ? [...regionGraph.nodes.values()].filter((node) => filterIds.has(node.id))
      : [...regionGraph.nodes.values()];

  const availableFilterViews = [
    ...new Set([...Object.keys(context.schema.metadata.views ?? {}), ...Object.keys(context.space.views ?? {})]),
  ].sort((a, b) => a.localeCompare(b));

  return {
    schemaId: context.schema.$id,
    graph: exportSpaceGraph(shownNodes, context.schema.metadata),
    ...(filterIds && mode === 'highlight' && !skipHighlight ? { highlighted: [...filterIds] } : {}),
    ...(filterParameters !== undefined ? { filterParameters } : {}),
    availableFilterViews,
  };
}
