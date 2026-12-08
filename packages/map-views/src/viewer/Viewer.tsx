import { useEffect, useMemo, useRef, useState } from 'react';
import {
  resolveFilterViewParameters,
  type SpaceGraph,
  type SpaceNode,
  spaceGraphFrom,
} from 'structured-context/browser';
import { FilterViewControls } from '../components/FilterViewControls';
import { MapView } from '../components/MapView';
import { MapViewControls } from '../components/MapViewControls';
import { annotationsFrom } from '../core/annotations';
import {
  type FilterParameterValues,
  type FilterViewMode,
  type MapViewDefinition,
  normalizeFilterParams,
  type ParameterValues,
  resolveFilterViewSelection,
  shouldSkipHighlight,
  sortedFilterViewNames,
} from '../core/definition';
import type { SpaceSnapshot } from '../core/space-snapshot';
import { evaluateFilterView } from './filter-view';

/**
 * A page-filling viewer for one or more space snapshots. Hosts supply the snapshots and anything
 * specific to where the page is shown. See docs/architecture.md.
 */

type ViewerProps = {
  spaces: SpaceSnapshot[];
  /** Accessible name for each card, for hosts whose surroundings read it. Cards keep their default name without it. */
  cardLabel?: (node: SpaceNode, graph: SpaceGraph, definition: MapViewDefinition) => string;
};

export function Viewer({ spaces, cardLabel }: ViewerProps) {
  const [spaceName, setSpaceName] = useState(spaces[0]!.space);
  const space = spaces.find((s) => s.space === spaceName)!;
  const [viewId, setViewId] = useState(space.definitions[0]?.id);
  const definition = space.definitions.find((d) => d.id === viewId) ?? space.definitions[0];
  const [values, setValues] = useState<ParameterValues>({});
  const [filterView, setFilterView] = useState<string | null | undefined>();
  const [filterMode, setFilterMode] = useState<FilterViewMode | undefined>();
  const [filterValues, setFilterValues] = useState<FilterParameterValues>({});
  const [selectedId, setSelectedId] = useState<SpaceNode['id']>();

  const graph = useMemo(() => spaceGraphFrom(space.graph), [space]);
  const views = space.graph.views;
  const availableFilterViews = useMemo(() => sortedFilterViewNames(views), [views]);
  const {
    requested: requestedFilterViewName,
    active: activeFilterViewName,
    missing: missingFilterViewName,
    mode: effectiveFilterMode,
  } = resolveFilterViewSelection(definition, availableFilterViews, { view: filterView, mode: filterMode });
  const filterParameters = useMemo(
    () => (activeFilterViewName ? resolveFilterViewParameters({ views }, activeFilterViewName, graph) : []),
    [activeFilterViewName, views, graph],
  );
  const {
    graph: displayGraph,
    highlighted,
    error: filterError,
  } = useViewerFilterView(graph, views, activeFilterViewName, filterValues, effectiveFilterMode, filterParameters);

  const annotated = useMemo(() => annotationsFrom(space.validation, graph), [space, graph]);
  const mapRef = useCardLabels(graph, definition, cardLabel);

  if (!definition) return <p className="viewer-message">No map views apply to the schema of "{space.space}".</p>;
  const selected = selectedId ? graph.nodes.get(selectedId) : undefined;
  const results = selected ? (annotated.annotations.get(selected.id) ?? []) : [];

  const resetFilterState = () => {
    setFilterView(undefined);
    setFilterMode(undefined);
    setFilterValues({});
  };

  return (
    <div className="viewer-root">
      <header className="viewer-bar">
        {spaces.length > 1 && (
          <select
            aria-label="Space"
            value={spaceName}
            onChange={(e) => {
              const next = spaces.find((s) => s.space === e.target.value)!;
              setSpaceName(next.space);
              setViewId(next.definitions[0]?.id);
              setValues({});
              resetFilterState();
              setSelectedId(undefined);
            }}
          >
            {spaces.map((s) => (
              <option key={s.space} value={s.space}>
                {s.space}
              </option>
            ))}
          </select>
        )}
        {space.definitions.length > 1 && (
          <select
            aria-label="Map view"
            value={definition.id}
            onChange={(e) => {
              setViewId(e.target.value);
              setValues({});
              resetFilterState();
            }}
          >
            {space.definitions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        )}
        <MapViewControls
          definition={definition}
          values={values}
          onChange={(name, value) => setValues((prev) => ({ ...prev, [name]: value }))}
        />
        <FilterViewControls
          parameters={filterParameters}
          values={filterValues}
          mode={effectiveFilterMode}
          onChange={(name, next) => setFilterValues((prev) => ({ ...prev, [name]: next }))}
          onModeChange={setFilterMode}
          availableViews={availableFilterViews}
          viewName={requestedFilterViewName}
          onViewChange={(name) => {
            setFilterView(name ?? null);
            setFilterValues({});
          }}
        />
      </header>
      {missingFilterViewName && (
        <p className="viewer-notice viewer-muted" role="status">
          Filter view "{missingFilterViewName}" is not defined in this space or its schema.
        </p>
      )}
      {filterError && (
        <p className="viewer-notice viewer-error" role="alert">
          {filterError}
        </p>
      )}
      <div className="viewer-body">
        <div className="viewer-map" ref={mapRef}>
          {displayGraph && (
            <MapView
              definition={definition}
              graph={displayGraph}
              values={values}
              views={views}
              annotations={annotated.annotations}
              highlighted={highlighted}
              onNodeSelect={(node) => setSelectedId(node.id)}
            />
          )}
        </div>
        {(selected || annotated.unattached.length > 0) && (
          <aside className="viewer-panel" aria-label="Validation results">
            {selected && (
              <section>
                <button
                  type="button"
                  className="viewer-close"
                  aria-label="Close"
                  onClick={() => setSelectedId(undefined)}
                >
                  ×
                </button>
                <p className="viewer-type">{selected.resolvedType}</p>
                <h2>{selected.title}</h2>
                {results.length > 0 && (
                  <>
                    <h3>Validation</h3>
                    <Results items={results} />
                  </>
                )}
                <Fields data={selected.schemaData} />
                {selected.content && (
                  <>
                    <h3>Content</h3>
                    <p className="viewer-content">{selected.content}</p>
                  </>
                )}
                {selected.source && <p className="viewer-muted">{selected.source.file}</p>}
              </section>
            )}
            {annotated.unattached.length > 0 && (
              <section>
                <h3>Not on a node ({annotated.unattached.length})</h3>
                <Results items={annotated.unattached} />
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

const SKIPPED_FIELDS = new Set(['title', 'type', 'content']);
const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
const asText = (v: unknown): string =>
  Array.isArray(v) ? v.map(asText).join(', ') : v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v);

/** The node's fields as a list; the title, type and body are shown elsewhere. */
function Fields({ data }: { data: Record<string, unknown> }) {
  const fields = Object.entries(data).filter(([name, value]) => !SKIPPED_FIELDS.has(name) && !isEmpty(value));
  if (fields.length === 0) return null;
  return (
    <>
      <h3>Fields</h3>
      <dl className="viewer-fields">
        {fields.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{asText(value)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Results({
  items,
}: {
  items: readonly { severity: string; source: string; ruleId?: string; message: string; nodeId?: string }[];
}) {
  return (
    <ul className="viewer-results">
      {items.map((a, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static list with no stable identity beyond position.
        <li key={i}>
          <span className={`viewer-severity viewer-${a.severity}`}>{a.severity}</span>{' '}
          <span className="viewer-muted">{a.ruleId ? `${a.source} · ${a.ruleId}` : a.source}</span>
          {a.nodeId && <span className="viewer-muted"> · {a.nodeId}</span>}
          <div>{a.message}</div>
        </li>
      ))}
    </ul>
  );
}

/** Names each card with `cardLabel`, again whenever the map view redraws its cards. */
function useCardLabels(
  graph: SpaceGraph,
  definition: MapViewDefinition | undefined,
  cardLabel: ViewerProps['cardLabel'],
) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || !definition || !cardLabel) return;
    const stamp = () => {
      for (const card of root.querySelectorAll<HTMLElement>('[data-node-id]')) {
        const node = graph.nodes.get(card.dataset.nodeId as SpaceNode['id']);
        if (node) card.setAttribute('aria-label', cardLabel(node, graph, definition));
      }
    };
    stamp();
    const observer = new MutationObserver(stamp);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [graph, definition, cardLabel]);
  return ref;
}

type ViewerFilterResult = {
  graph: SpaceGraph;
  views: SpaceSnapshot['graph']['views'];
  filterView: string;
  filterValues: FilterParameterValues;
  mode: FilterViewMode;
  result?: SpaceGraph;
  highlighted?: ReadonlySet<SpaceNode['id']>;
  error?: string;
};

function useViewerFilterView(
  graph: SpaceGraph,
  views: SpaceSnapshot['graph']['views'],
  filterView: string | undefined,
  filterValues: FilterParameterValues,
  mode: FilterViewMode,
  filterParameters: ReturnType<typeof resolveFilterViewParameters>,
): { graph: SpaceGraph | undefined; highlighted?: ReadonlySet<SpaceNode['id']>; error?: string } {
  const [state, setState] = useState<ViewerFilterResult>();
  const skip = !filterView || shouldSkipHighlight(mode, filterParameters, normalizeFilterParams(filterValues));

  useEffect(() => {
    if (skip || !filterView) return;
    let cancelled = false;
    evaluateFilterView(graph, views, { filterView, filterParams: filterValues, filterMode: mode })
      .then((evaluated) => {
        if (!cancelled) {
          setState({
            graph,
            views,
            filterView,
            filterValues,
            mode,
            result: evaluated.graph,
            highlighted: evaluated.highlighted,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          setState({
            graph,
            views,
            filterView,
            filterValues,
            mode,
            error: `Failed to apply filter view "${filterView}": ${message}`,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [skip, graph, views, filterView, filterValues, mode]);

  if (skip) return { graph };
  if (
    state &&
    state.graph === graph &&
    state.views === views &&
    state.filterView === filterView &&
    state.filterValues === filterValues &&
    state.mode === mode
  ) {
    return {
      graph:
        state.error && mode === 'filter' ? undefined : (state.result ?? (mode === 'highlight' ? graph : undefined)),
      highlighted: state.highlighted,
      error: state.error,
    };
  }
  return { graph: mode === 'highlight' ? graph : undefined };
}
