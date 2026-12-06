import { createContext, useContext } from 'react';
import type { SpaceNode } from 'structured-context/api';

/** Node IDs emphasised in highlight mode, or undefined when no highlight is active. */
export const HighlightContext = createContext<ReadonlySet<SpaceNode['id']> | undefined>(undefined);

export const useHighlighted = () => useContext(HighlightContext);

export const highlightAttr = (
  highlighted: ReadonlySet<SpaceNode['id']> | undefined,
  id: SpaceNode['id'],
): 'true' | 'false' | undefined => (highlighted ? (highlighted.has(id) ? 'true' : 'false') : undefined);
