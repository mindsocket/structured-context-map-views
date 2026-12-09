import { useEffect, useMemo, useState } from 'react';
import type { SpaceNode } from 'structured-context/api';
import {
  annotationsFrom,
  FilterViewControls,
  MapView,
  MapViewControls,
  type MapViewDefinition,
  mapViewsForSchema,
  useFilterView,
  useLatestResult,
  viewValidationLevel,
} from 'structured-context-map-views';
import { fetchJson, fetchSpace, fetchValidation, spaceUrl, validationUrl } from './api';
import { NodeDetails } from './NodeDetails';
import { UnattachedAnnotationPanel } from './UnattachedAnnotationPanel';
import { useSourcesRevision } from './useSourcesRevision';
import { useUrlState } from './useUrlState';

type SpaceListItem = { name: string };
type MapViewsResponse = { definitions: MapViewDefinition[]; errors: { path: string; message: string }[] };

export function App() {
  const {
    spaceName,
    mapViewId,
    focus,
    values,
    filterValues,
    filterMode,
    filterView,
    setSpaceName,
    setMapViewId,
    setFocus,
    setValue,
    setFilterValue,
    setFilterMode,
    setFilterView,
  } = useUrlState();
  // Held by id so a refresh shows the node's new content, or closes the panel when the node is gone.
  const [selectedNodeId, setSelectedNodeId] = useState<SpaceNode['id']>();
  const [unattachedPanelOpen, setUnattachedPanelOpen] = useState(false);

  const revision = useSourcesRevision();
  const spaceList = useLatestResult(() => fetchJson<SpaceListItem[]>('/api/spaces'), [revision]);
  const allDefinitions = useLatestResult(() => fetchJson<MapViewsResponse>('/api/map-views'), [revision]);
  const fullSpace = useLatestResult(
    spaceName ? () => fetchSpace(spaceUrl(spaceName)) : undefined,
    [spaceName, revision],
    spaceName,
  );
  const selectedNode = selectedNodeId === undefined ? undefined : fullSpace.value?.graph.nodes.get(selectedNodeId);

  const applicableDefinitions = useMemo(
    () => (fullSpace.value ? mapViewsForSchema(allDefinitions.value?.definitions ?? [], fullSpace.value.schemaId) : []),
    [allDefinitions.value?.definitions, fullSpace.value],
  );
  const activeDefinition = applicableDefinitions.find((d) => d.id === mapViewId) ?? applicableDefinitions[0];
  // Settle on the map view actually drawn, so the URL names it and a stale or missing `view` is replaced.
  useEffect(() => {
    if (activeDefinition && activeDefinition.id !== mapViewId) setMapViewId(activeDefinition.id);
  }, [activeDefinition, mapViewId, setMapViewId]);

  const filter = useFilterView(fullSpace.value?.graph, fullSpace.value?.views, activeDefinition, {
    view: filterView,
    mode: filterMode,
    values: filterValues,
  });

  // Validation runs only when the map view asks to show its results.
  const validationLevel = activeDefinition ? viewValidationLevel(activeDefinition, values) : 'off';
  const validationResults = useLatestResult(
    spaceName && validationLevel !== 'off' ? () => fetchValidation(validationUrl(spaceName)) : undefined,
    [spaceName, validationLevel, revision],
    spaceName,
  );
  // Attached against the full space, so a selection that leaves nodes out doesn't make their results look unattached.
  const { annotations, unattached } = useMemo(
    () =>
      fullSpace.value && validationResults.value
        ? annotationsFrom(validationResults.value, fullSpace.value.graph)
        : { annotations: undefined, unattached: [] },
    [fullSpace.value, validationResults.value],
  );

  const isLoading = spaceList.pending || allDefinitions.pending || fullSpace.pending || validationResults.pending;
  const error = spaceList.error ?? allDefinitions.error ?? fullSpace.error ?? filter.error ?? validationResults.error;

  const chooseSpace = (name: string) => {
    setSelectedNodeId(undefined);
    setSpaceName(name);
  };

  return (
    <div className="app">
      <header className="bar">
        <h1>Structured Context Navigator</h1>
        <select value={spaceName} onChange={(e) => chooseSpace(e.target.value)} aria-label="Space">
          <option value="">Choose a space…</option>
          {spaceList.value?.map((s) => (
            <option key={s.name} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
        {applicableDefinitions.length > 0 && (
          <select value={activeDefinition?.id} onChange={(e) => setMapViewId(e.target.value)} aria-label="Map view">
            {applicableDefinitions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title}
              </option>
            ))}
          </select>
        )}
        {fullSpace.value && <span className="muted">schema: {fullSpace.value.schemaId ?? 'none'}</span>}
        {unattached.length > 0 && (
          <button type="button" className="link" onClick={() => setUnattachedPanelOpen((open) => !open)}>
            {unattached.length} validation {unattached.length === 1 ? 'result isn’t' : 'results aren’t'} on a node
          </button>
        )}
        {isLoading && <span className="muted">Loading…</span>}
      </header>
      {activeDefinition && (
        <div className="params">
          <MapViewControls definition={activeDefinition} values={values} onChange={setValue} />
          <FilterViewControls
            parameters={filter.parameters}
            values={filterValues}
            mode={filter.mode}
            onChange={setFilterValue}
            onModeChange={setFilterMode}
            availableViews={filter.availableViews}
            viewName={filter.requestedView}
            onViewChange={setFilterView}
          />
        </div>
      )}
      {filter.missingView && (
        <p className="notice muted" role="status">
          Filter view "{filter.missingView}" is not defined in this space or its schema.
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {allDefinitions.value?.errors.map((e) => (
        <p key={e.path} className="error" role="alert">
          {e.message}
        </p>
      ))}
      {fullSpace.value && !activeDefinition && (
        <p className="notice muted">No map view applies to this space's schema.</p>
      )}
      {!spaceName && !spaceList.pending && !error && (
        <p className="notice muted">Choose a space to see its map views.</p>
      )}
      <main>
        <div className="map">
          {filter.graph && activeDefinition && (
            <MapView
              definition={activeDefinition}
              graph={filter.graph}
              values={values}
              views={fullSpace.value?.views}
              annotations={annotations}
              highlighted={filter.highlighted}
              onNodeSelect={(node) => setSelectedNodeId(node.id)}
              focus={(focus || undefined) as SpaceNode['id'] | undefined}
              onFocusChange={setFocus}
            />
          )}
        </div>
        {unattachedPanelOpen && unattached.length > 0 ? (
          <UnattachedAnnotationPanel unattached={unattached} onClose={() => setUnattachedPanelOpen(false)} />
        ) : (
          selectedNode && (
            <NodeDetails
              node={selectedNode}
              annotations={annotations?.get(selectedNode.id)}
              onClose={() => setSelectedNodeId(undefined)}
            />
          )
        )}
      </main>
    </div>
  );
}
