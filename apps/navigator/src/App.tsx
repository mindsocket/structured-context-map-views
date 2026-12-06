import { useEffect, useMemo, useState } from 'react';
import type { SpaceNode } from 'structured-context/api';
import {
  annotationsFrom,
  type FilterParameterSpec,
  FilterViewControls,
  MapView,
  MapViewControls,
  type MapViewDefinition,
  mapViewsForSchema,
  selectionFilter,
  viewValidationLevel,
} from 'structured-context-map-views';
import { fetchJson, fetchSpace, fetchValidation, type Space, spaceUrl, validationUrl } from './api';
import { NodeDetails } from './NodeDetails';
import { UnattachedAnnotationPanel } from './UnattachedAnnotationPanel';
import { useFetched } from './useFetched';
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
  const [selectedNode, setSelectedNode] = useState<SpaceNode>();
  const [unattachedPanelOpen, setUnattachedPanelOpen] = useState(false);

  const spaceList = useFetched('/api/spaces', fetchJson<SpaceListItem[]>);
  const allDefinitions = useFetched('/api/map-views', fetchJson<MapViewsResponse>);
  // The whole space, unfiltered: gives the schema (to pick map views) and the nodes validation results attach to.
  const fullSpace = useFetched(spaceName ? spaceUrl(spaceName) : undefined, fetchSpace);

  const applicableDefinitions = useMemo(
    () => mapViewsForSchema(allDefinitions.data?.definitions ?? [], fullSpace.data?.schemaId),
    [allDefinitions.data?.definitions, fullSpace.data?.schemaId],
  );
  const activeDefinition = applicableDefinitions.find((d) => d.id === mapViewId) ?? applicableDefinitions[0];
  // Settle on the map view actually drawn, so the URL names it and a stale or missing `view` is replaced.
  useEffect(() => {
    if (activeDefinition && activeDefinition.id !== mapViewId) setMapViewId(activeDefinition.id);
  }, [activeDefinition, mapViewId, setMapViewId]);

  const selectionExpression = activeDefinition ? selectionFilter(activeDefinition, values) : undefined;
  const availableFilterViews = fullSpace.data?.availableFilterViews ?? [];
  const requestedFilterViewName =
    filterView === undefined ? activeDefinition?.filterView?.name : (filterView ?? undefined);
  const missingFilterViewName =
    fullSpace.data && requestedFilterViewName && !availableFilterViews.includes(requestedFilterViewName)
      ? requestedFilterViewName
      : undefined;
  // Wait for fullSpace before evaluating a filter view so an unknown name degrades to None with a notice instead of failing the map.
  const activeFilterViewName =
    fullSpace.data && requestedFilterViewName && !missingFilterViewName ? requestedFilterViewName : undefined;
  const effectiveFilterMode = filterMode ?? activeDefinition?.filterView?.mode ?? 'filter';

  const needsFilteredFetch = Boolean(selectionExpression || activeFilterViewName);
  const filteredSpace = useFetched(
    spaceName && needsFilteredFetch
      ? spaceUrl(spaceName, {
          filter: selectionExpression,
          filterView: activeFilterViewName,
          filterMode: activeFilterViewName ? effectiveFilterMode : undefined,
          filterParams: activeFilterViewName ? filterValues : undefined,
        })
      : undefined,
    fetchSpace,
  );
  // Keep the last loaded filter parameter list across reloads so picking a checkbox doesn't unmount the open dropdown.
  const filterParamsScope = activeFilterViewName ? `${spaceName}\0${activeFilterViewName}` : undefined;
  const [cachedFilterParams, setCachedFilterParams] = useState<{
    scope: string;
    parameters: FilterParameterSpec[];
  }>();
  useEffect(() => {
    if (filteredSpace.error) {
      setCachedFilterParams(undefined);
    } else if (filterParamsScope && filteredSpace.data?.filterParameters) {
      setCachedFilterParams({ scope: filterParamsScope, parameters: filteredSpace.data.filterParameters });
    }
  }, [filterParamsScope, filteredSpace.data?.filterParameters, filteredSpace.error]);
  const filterParameters =
    filterParamsScope && cachedFilterParams?.scope === filterParamsScope ? cachedFilterParams.parameters : [];

  // Keep the previous map mounted while a filter parameter or mode update loads for the same space, map view, and filter view.
  const mapScope = `${spaceName}\0${activeDefinition?.id ?? ''}\0${activeFilterViewName ?? ''}`;
  const [cachedMapSpace, setCachedMapSpace] = useState<{ scope: string; space: Space }>();
  useEffect(() => {
    if (filteredSpace.error) {
      setCachedMapSpace(undefined);
    } else if (needsFilteredFetch && filteredSpace.data) {
      setCachedMapSpace({ scope: mapScope, space: filteredSpace.data });
    }
  }, [mapScope, needsFilteredFetch, filteredSpace.data, filteredSpace.error]);

  // The unfiltered space stands in only for map views without a selection or filter view, never for a pending one.
  const mapSpace = needsFilteredFetch
    ? (filteredSpace.data ?? (cachedMapSpace?.scope === mapScope ? cachedMapSpace.space : undefined))
    : fullSpace.data;

  // Validation runs only when the map view asks to show its results.
  const validationLevel = activeDefinition ? viewValidationLevel(activeDefinition, values) : 'off';
  const validationResults = useFetched(
    spaceName && validationLevel !== 'off' ? validationUrl(spaceName) : undefined,
    fetchValidation,
  );
  // Attached against the full space, so a selection that leaves nodes out doesn't make their results look unattached.
  const { annotations, unattached } = useMemo(
    () =>
      fullSpace.data && validationResults.data
        ? annotationsFrom(validationResults.data, fullSpace.data.graph)
        : { annotations: undefined, unattached: [] },
    [fullSpace.data, validationResults.data],
  );

  const isLoading =
    spaceList.loading ||
    allDefinitions.loading ||
    fullSpace.loading ||
    (needsFilteredFetch && filteredSpace.loading) ||
    validationResults.loading;
  const error =
    spaceList.error ?? allDefinitions.error ?? fullSpace.error ?? filteredSpace.error ?? validationResults.error;

  const chooseSpace = (name: string) => {
    setSelectedNode(undefined);
    setSpaceName(name);
  };

  const showFilterControls = Boolean(requestedFilterViewName || availableFilterViews.length > 0);
  const hasControls = Boolean(activeDefinition && activeDefinition.parameters.length > 0) || showFilterControls;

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
      {activeDefinition && hasControls && (
        <div className="params">
          <MapViewControls definition={activeDefinition} values={values} onChange={setValue} />
          {showFilterControls && (
            <FilterViewControls
              parameters={filterParameters}
              values={filterValues}
              mode={effectiveFilterMode}
              onChange={setFilterValue}
              onModeChange={setFilterMode}
              availableViews={availableFilterViews}
              viewName={requestedFilterViewName}
              onViewChange={setFilterView}
            />
          )}
        </div>
      )}
      {missingFilterViewName && (
        <p className="notice muted" role="status">
          Filter view "{missingFilterViewName}" is not defined in this space or its schema.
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
      {!spaceName && !spaceList.loading && !error && (
        <p className="notice muted">Choose a space to see its map views.</p>
      )}
      <main>
        <div className="map">
          {mapSpace && activeDefinition && (
            <MapView
              definition={activeDefinition}
              graph={mapSpace.graph}
              values={values}
              annotations={annotations}
              highlighted={mapSpace.highlighted}
              onNodeSelect={setSelectedNode}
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
              onClose={() => setSelectedNode(undefined)}
            />
          )
        )}
      </main>
    </div>
  );
}
