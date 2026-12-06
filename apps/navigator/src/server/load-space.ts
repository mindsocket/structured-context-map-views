import { type Config, createSpaceContext, exportSpaceGraph } from 'structured-context/api';
import type { FilterViewMode } from 'structured-context-map-views';
import { loadMapViewSpace } from 'structured-context-map-views/node';
import type { SpaceResponse } from '../space-response';

type LoadSpaceOptions = {
  filter?: string;
  filterView?: string;
  filterParams?: Record<string, string[]>;
  filterMode?: FilterViewMode;
};

export async function loadSpace(
  spaceName: string,
  config: Config,
  options: LoadSpaceOptions = {},
): Promise<SpaceResponse> {
  const context = createSpaceContext(spaceName, config);
  const { graph, highlighted, filterParameters, availableFilterViews } = await loadMapViewSpace(context, {
    regionFilter: options.filter,
    filterView: options.filterView,
    filterParams: options.filterParams,
    filterMode: options.filterMode,
  });

  return {
    schemaId: context.schema.$id,
    graph: exportSpaceGraph([...graph.nodes.values()], context.schema.metadata),
    ...(highlighted ? { highlighted: [...highlighted] } : {}),
    ...(filterParameters !== undefined ? { filterParameters } : {}),
    availableFilterViews,
  };
}
