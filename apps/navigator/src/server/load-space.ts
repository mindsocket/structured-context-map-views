import { assembleSpaceGraph, exportSpaceGraph } from 'structured-context/api';
import type { SpaceResponse } from '../space-response';
import type { LiveSpace } from './live-spaces';

export async function loadSpace({ context, readResult }: LiveSpace): Promise<SpaceResponse> {
  const graph = await assembleSpaceGraph(context, { readResult });

  return {
    schemaId: context.schema.$id,
    graph: exportSpaceGraph([...graph.nodes.values()], context.schema.metadata, { views: context.views }),
  };
}
