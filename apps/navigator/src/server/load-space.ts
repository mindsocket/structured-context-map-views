import { assembleSpaceGraph, type Config, createSpaceContext, exportSpaceGraph } from 'structured-context/api';
import type { SpaceResponse } from '../space-response';

export async function loadSpace(spaceName: string, config: Config): Promise<SpaceResponse> {
  const context = createSpaceContext(spaceName, config);
  const graph = await assembleSpaceGraph(context, {});

  return {
    schemaId: context.schema.$id,
    graph: exportSpaceGraph([...graph.nodes.values()], context.schema.metadata, { views: context.views }),
  };
}
