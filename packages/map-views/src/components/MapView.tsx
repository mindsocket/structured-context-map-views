import { type ComponentType, useEffect, useId, useMemo, useState } from 'react';
import { applyFilter, type SpaceGraph, type SpaceNode } from 'structured-context/browser';
import { type AnnotationIndex, filterAnnotations } from '../core/annotations';
import { type LayoutConfig, type MapViewDefinition, type ParameterValues, resolveRegions } from '../core/definition';
import { AnnotationsContext } from './annotations-context';
import { GraphLayout } from './GraphLayout';
import { HighlightContext } from './highlight-context';
import { LandscapeLayout } from './LandscapeLayout';
import type { LayoutProps } from './layout';
import { NeighbourhoodLayout } from './NeighbourhoodLayout';
import { TreeLayout } from './TreeLayout';
import { XYLayout } from './XYLayout';

type FilterViews = NonNullable<Parameters<typeof applyFilter>[2]>['views'];

type Props = {
  definition: MapViewDefinition;
  graph: SpaceGraph;
  /** Current parameter values (host-owned session state); missing values use defaults. */
  values?: ParameterValues;
  /** Named filter views (from `SpaceGraphData.views` or `SpaceContext.views`) for evaluating `select.filter`. */
  views?: FilterViews;
  /**
   * Validation results by node (see `annotationsFrom`). Which of them show, and at what severity, is
   * the region's `nodes.validation` setting; with none supplied, nothing is drawn.
   */
  annotations?: AnnotationIndex;
  /** Node IDs to emphasise while dimming all others; omit when no highlight is active. */
  highlighted?: ReadonlySet<SpaceNode['id']>;
  onNodeSelect?: (node: SpaceNode) => void;
  focus?: LayoutProps['focus'];
  onFocusChange?: LayoutProps['onFocusChange'];
};

const EMPTY: AnnotationIndex = new Map();

const LAYOUTS: { [T in LayoutConfig['type']]: ComponentType<LayoutProps<LayoutConfig<T>>> } = {
  tree: TreeLayout,
  landscape: LandscapeLayout,
  xy: XYLayout,
  neighbourhood: NeighbourhoodLayout,
  graph: GraphLayout,
};

/** Renders a map view definition against a space. Sizes to its container and scrolls within it. */
export function MapView({
  definition,
  graph,
  values,
  views,
  annotations,
  highlighted,
  onNodeSelect,
  focus,
  onFocusChange,
}: Props) {
  const instanceId = useId();
  const regions = useMemo(() => resolveRegions(definition, values), [definition, values]);
  // PROTOTYPE: only the first region is rendered. Arranging several regions is undesigned (#8).
  const region = regions[0]!;
  // TypeScript can't relate the region's layout type to the component it indexes.
  const Layout = LAYOUTS[region.layout.type] as ComponentType<LayoutProps>;

  const { graph: activeGraph, error: filterError } = useRegionFilter(graph, region.select?.filter, views);

  const { validation, validationSources } = region.nodes;
  const visibleAnnotations = useMemo(
    () => (annotations ? filterAnnotations(annotations, validation, validationSources) : EMPTY),
    [annotations, validation, validationSources],
  );

  return (
    <AnnotationsContext.Provider value={visibleAnnotations}>
      <HighlightContext.Provider value={highlighted}>
        <div data-mv-part="canvas" className="mv:h-full mv:w-full mv:overflow-auto mv:bg-surface mv:text-ink">
          {filterError ? (
            <p role="alert" data-mv-part="error" className="mv:p-4 mv:text-sm mv:text-error">
              {filterError}
            </p>
          ) : activeGraph ? (
            <Layout
              graph={activeGraph}
              region={region}
              instanceId={instanceId}
              onNodeSelect={onNodeSelect}
              focus={focus}
              onFocusChange={onFocusChange}
            />
          ) : null}
        </div>
      </HighlightContext.Provider>
    </AnnotationsContext.Provider>
  );
}

type FilterResult = {
  graph: SpaceGraph;
  filter: string;
  views: FilterViews;
  result?: SpaceGraph;
  error?: string;
};

/**
 * Evaluate a region's `select.filter` in the browser. Without a filter, returns `graph` synchronously
 * so static rendering stays unaffected; with a filter, never falls back to the unfiltered graph.
 */
function useRegionFilter(
  graph: SpaceGraph,
  filter: string | undefined,
  views: FilterViews,
): { graph: SpaceGraph | undefined; error: string | undefined } {
  const [state, setState] = useState<FilterResult>();

  useEffect(() => {
    if (!filter) return;
    let cancelled = false;
    applyFilter(graph, filter, views ? { views } : undefined)
      .then((result) => {
        if (!cancelled) setState({ graph, filter, views, result });
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          setState({ graph, filter, views, error: `Failed to apply region filter "${filter}": ${message}` });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [graph, filter, views]);

  if (!filter) return { graph, error: undefined };
  if (state && state.graph === graph && state.filter === filter && state.views === views) {
    return { graph: state.result, error: state.error };
  }
  return { graph: undefined, error: undefined };
}
