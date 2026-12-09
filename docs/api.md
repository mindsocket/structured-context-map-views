# API

The library is pre-1.0: its exports may change between minor versions.

| Entry point | Contents |
|---|---|
| `structured-context-map-views` | Rendering a map view, its parameter controls, and parsing definitions |
| `structured-context-map-views/node` | Finding definitions on disk, and the folders to watch for live refresh. Node only |
| `structured-context-map-views/html` | Writing a self-contained page: `fillPage` and `readDefinitionFolders`. Node only |
| `structured-context-map-views/styles.css` | Prebuilt styles, required by the components |

## Rendering a map view

```tsx
import { FilterViewControls, MapView, MapViewControls, useFilterView } from 'structured-context-map-views';
import 'structured-context-map-views/styles.css';

const filter = useFilterView(graph, views, definition, { view: filterView, mode: filterMode, values: filterValues });

<MapViewControls definition={definition} values={values} onChange={(name, value) => setValues({ ...values, [name]: value })} />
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
{filter.graph && (
  <MapView definition={definition} graph={filter.graph} values={values} views={views} highlighted={filter.highlighted} onNodeSelect={(node) => open(node)} />
)}
```

`graph` is a structured-context `SpaceGraph` (see [Data](#data)); `values` and the controls' `onChange` belong to the host. `useFilterView` resolves the active filter view against the definition's default and the space's `views`, computes parameter options, and evaluates filter or highlight mode in the browser. `filter.graph` is undefined before the first filter-mode result and when evaluation fails. Pass `views` (named filter views from `SpaceGraphData.views` or `SpaceContext.views`) to `MapView` as well so it can evaluate a region's `select.filter` when it names a filter view. Pass `annotations` to show validation results (see [Validation results](#validation-results)), and `highlighted` to emphasise matching nodes while dimming the rest. `focus` and `onFocusChange` set and follow the [focus](concepts.md#focus), for layouts arranged around one node.

A host that lays out the controls itself builds them from `useParameterControls` and `ParameterInput`.

## Definitions

A Node host loads definitions with `loadMapViewDefinitions` (from `/node`; see [where definitions are found](definitions.md#where-definitions-are-found)) and lists those for the space's schema with `mapViewsForSchema(definitions, context.schema.$id)`. Browser-only hosts get the result from a server. Skip validation when `viewValidationLevel(definition, values)` is `off`.

## Data

Map views take structured-context's `SpaceGraph`. A Node host passes the unfiltered graph from `assembleSpaceGraph` alongside `context.views`. A host whose server and browser are separate sends the wire format: `exportSpaceGraph` on the server (with `views`), `spaceGraphFrom` (from `structured-context/browser`) in the browser; see `apps/navigator/src/server/load-space.ts`.

## Live refresh

To redraw a map view as the files it is read from change, the host acts on the kind of change it sees:

- A note in the space: re-read just that note with structured-context's `refreshReadResult`, keeping the space's context and read result between changes.
- The config or the space's schema: create the space's context and read the space again.
- A map view definition: load the definitions again. `mapViewDefinitionFolders` (from `/node`) lists the folders they come from.

Then pass the new graph (and new validation results, when shown) to the map view without unmounting it. `useFilterView` and a region's `select.filter` keep their latest result while they evaluate the new graph, so the map view neither empties nor loses its scroll position. The host keeps showing the data it has while it fetches the new data, but passes no graph while another space loads: the kept results would otherwise belong to the previous space. The navigator uses TanStack Query for both. Hold the selected node by id and look it up in the new graph.

The navigator does all of this (`apps/navigator/src/server/live-spaces.ts`, `apps/navigator/src/main.tsx`, `apps/navigator/src/App.tsx`).

## The `export` command

`structured-context-map-views [--config <file>] export <space> [options]` prints a JSON snapshot of a space (its graph, validation results and applicable map view definitions), so a host that can't run structured-context can render a map view from it.

In the output, `graph` is the wire format above and `validation` is what `annotationsFrom` takes.

## Publishing as a Claude artifact

Publish `dist/artifact.html`, unedited, as a Claude artifact declaring the `db` capability. Write each space as `spaces/<space>` from the `export` document: `{ schemaId, graph, validation, definitions }`, the last three as JSON strings. One artifact shows every space in the collection, and refreshing is writing the documents again.

## Rendering to an HTML file

`sctx-map-views` is a structured-context plugin. Name it in a space's `plugins`, or put it in the config root's plugins folder, and `sctx render <space> map-views.html -o map.html` writes one HTML file with the page, its scripts and the space's data inlined. Validation takes the `-d` options `semantic`, `depth`, `ruleFilter` (comma-separated) and `includeGated`.

## Validation results

`annotationsFrom(input, graph)` attaches structured-context's validation issues to the graph's nodes. Pass its `annotations` to `MapView`. The definition's `nodes.validation` and `nodes.validationSources` choose which show.

The library draws the badge, and the host lists the messages. See `AnnotationList` in `apps/navigator/src/NodeDetails.tsx`.

## Drawing a tree yourself

A host that cannot mount React, such as a Claude Code mod, can draw a tree from `buildTree(graph, regionId, dag)`, the tree layout's projection, with `annotationsFrom` for the validation results.

## Theming

Override the `--mv-*` CSS variables on an ancestor of the map view (for example, mapping them onto the host's theme variables) to theme colours, sizing and opacity; `--mv-color-highlight` falls back to `--mv-color-accent`. See `packages/map-views/src/components/styles.css` for the full set.

For structural or per-type overrides, target elements by `data-mv-part` (such as `node`, `container`, `connector`, `badge`, `control`) combined with state and metadata attributes (such as `data-node-type`, `data-node-style`, `data-highlighted`, `data-repeat`, `data-severity`).
