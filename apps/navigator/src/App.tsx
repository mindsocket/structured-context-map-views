import { useQuery } from '@tanstack/react-query';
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
  viewValidationLevel,
} from 'structured-context-map-views';
import { fetchJson, fetchSpace, fetchValidation, spaceUrl, validationUrl } from './api';
import { NodeDetails } from './NodeDetails';
import { UnattachedAnnotationPanel } from './UnattachedAnnotationPanel';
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

  const spaceList = useQuery({ queryKey: ['spaces'], queryFn: () => fetchJson<SpaceListItem[]>('/api/spaces') });
  const allDefinitions = useQuery({
    queryKey: ['map-views'],
    queryFn: () => fetchJson<MapViewsResponse>('/api/map-views'),
  });
  const fullSpace = useQuery({
    queryKey: ['space', spaceName],
    queryFn: () => fetchSpace(spaceUrl(spaceName)),
    enabled: !!spaceName,
  });
  const selectedNode = selectedNodeId === undefined ? undefined : fullSpace.data?.graph.nodes.get(selectedNodeId);

  const applicableDefinitions = useMemo(
    () => (fullSpace.data ? mapViewsForSchema(allDefinitions.data?.definitions ?? [], fullSpace.data.schemaId) : []),
    [allDefinitions.data?.definitions, fullSpace.data],
  );
  const activeDefinition = applicableDefinitions.find((d) => d.id === mapViewId) ?? applicableDefinitions[0];
  // Settle on the map view actually drawn, so the URL names it and a stale or missing `view` is replaced.
  useEffect(() => {
    if (activeDefinition && activeDefinition.id !== mapViewId) setMapViewId(activeDefinition.id);
  }, [activeDefinition, mapViewId, setMapViewId]);

  const filter = useFilterView(fullSpace.data?.graph, fullSpace.data?.views, activeDefinition, {
    view: filterView,
    mode: filterMode,
    values: filterValues,
  });

  // Validation runs only when the map view asks to show its results.
  const validationLevel = activeDefinition ? viewValidationLevel(activeDefinition, values) : 'off';
  const validationShown = !!spaceName && validationLevel !== 'off';
  const validationResults = useQuery({
    queryKey: ['validation', spaceName],
    queryFn: () => fetchValidation(validationUrl(spaceName)),
    enabled: validationShown,
  });
  // A disabled query still returns what it last fetched.
  const validation = validationShown ? validationResults.data : undefined;
  // Attached against the full space, so a selection that leaves nodes out doesn't make their results look unattached.
  const { annotations, unattached } = useMemo(
    () =>
      fullSpace.data && validation
        ? annotationsFrom(validation, fullSpace.data.graph)
        : { annotations: undefined, unattached: [] },
    [fullSpace.data, validation],
  );

  const isLoading =
    spaceList.isFetching || allDefinitions.isFetching || fullSpace.isFetching || validationResults.isFetching;
  const error =
    spaceList.error?.message ??
    allDefinitions.error?.message ??
    fullSpace.error?.message ??
    filter.error ??
    (validationShown ? validationResults.error?.message : undefined);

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
          {spaceList.data?.map((s) => (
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
        {fullSpace.data && <span className="muted">schema: {fullSpace.data.schemaId ?? 'none'}</span>}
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
      {allDefinitions.data?.errors.map((e) => (
        <p key={e.path} className="error" role="alert">
          {e.message}
        </p>
      ))}
      {fullSpace.data && !activeDefinition && (
        <p className="notice muted">No map view applies to this space's schema.</p>
      )}
      {!spaceName && !spaceList.isPending && !error && (
        <p className="notice muted">Choose a space to see its map views.</p>
      )}
      <main>
        <div className="map">
          {filter.graph && activeDefinition && (
            <MapView
              definition={activeDefinition}
              graph={filter.graph}
              values={values}
              views={fullSpace.data?.views}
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
