import { type Config, createSpaceContext, exportSpaceGraph } from 'structured-context/api';
import { type LoadMapViewSpaceOptions, loadMapViewSpace } from 'structured-context-map-views/node';
import type { SpaceResponse } from '../space-response';

export async function loadSpace(
  spaceName: string,
  config: Config,
  options: Pick<LoadMapViewSpaceOptions, 'regionFilter' | 'filterView' | 'filterParams' | 'filterMode'> = {},
): Promise<SpaceResponse> {
  const context = createSpaceContext(spaceName, config);
  const { schemaId, graph, highlighted, filterParameters, availableFilterViews } = await loadMapViewSpace(
    context,
    options,
  );

  return {
    schemaId,
    graph: exportSpaceGraph([...graph.nodes.values()], context.schema.metadata),
    ...(highlighted ? { highlighted: [...highlighted] } : {}),
    ...(filterParameters !== undefined ? { filterParameters } : {}),
    availableFilterViews,
  };
}
