import type { spaceGraphFrom } from 'structured-context/browser';
import type { FilterParameterSpec } from 'structured-context-map-views';

/**
 * A space as the dev server sends it: structured-context's graph format, plus the schema `$id` map view
 * definitions are matched by. The browser rebuilds the graph with `spaceGraphFrom`.
 */
export type SpaceResponse = {
  schemaId: string | undefined;
  graph: Parameters<typeof spaceGraphFrom>[0];
  /** Node IDs emphasised when a filter view runs in highlight mode; omitted when no highlight is active. */
  highlighted?: string[];
  /** Resolved parameter specs and choices for the requested filter view. */
  filterParameters?: FilterParameterSpec[];
  /** Filter view names available on this space and its schema. */
  availableFilterViews?: string[];
};
