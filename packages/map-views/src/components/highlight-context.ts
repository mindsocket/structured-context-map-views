import { createContext, useContext } from 'react';
import type { SpaceNode } from 'structured-context/api';

/** Node IDs emphasised in highlight mode, or undefined when no highlight is active. */
export const HighlightContext = createContext<ReadonlySet<SpaceNode['id']> | undefined>(undefined);

export const useHighlighted = () => useContext(HighlightContext);
