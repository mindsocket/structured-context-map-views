import { assembleSpaceGraph, exportSpaceGraph, type SpaceContext } from 'structured-context/api';
import type { SpaceResponse } from '../space-response';

export async function loadSpace(context: SpaceContext): Promise<SpaceResponse> {
  const graph = await assembleSpaceGraph(context, {});

  return {
    schemaId: context.schema.$id,
    graph: exportSpaceGraph([...graph.nodes.values()], context.schema.metadata, { views: context.views }),
  };
}
