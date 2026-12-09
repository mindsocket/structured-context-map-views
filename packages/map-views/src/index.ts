/** The package's public surface. Everything else is internal; add an export here when a host needs it. */

export {
  type FilterParameterSpec,
  FilterViewControls,
} from './components/FilterViewControls';
export { MapView } from './components/MapView';
export { MapViewControls } from './components/MapViewControls';
export {
  MultiSelectParameterInput,
  ParameterInput,
  SelectParameterInput,
  ToggleParameterInput,
} from './components/ParameterInputs';
export {
  type FilterViewSelection,
  type FilterViewState,
  useFilterView,
} from './components/useFilterView';
export { useLatestResult } from './components/useLatestResult';
export { type ParameterControlState, useParameterControls } from './components/useParameterControls';
export {
  type AnnotationIndex,
  type AnnotationSource,
  annotationsFrom,
  type NodeAnnotation,
  type Severity,
  type UnattachedAnnotation,
  type ValidationInput,
  worstSeverity,
} from './core/annotations';
export {
  type FilterParameterValues,
  type FilterViewMode,
  MAP_VIEW_SCHEMAS,
  type MapViewDefinition,
  MapViewDefinitionError,
  mapViewsForSchema,
  type Parameter,
  type ParameterControl,
  type ParameterValues,
  parseMapViewDefinition,
  resolveFilterViewSelection,
  resolveParameterValues,
  viewValidationLevel,
} from './core/definition';
export { buildTree, type Tree, type TreeOccurrence } from './core/layouts/tree/projection';
