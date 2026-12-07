#!/usr/bin/env bash
# Pack the package, install the tarball into an empty project, typecheck a consumer without
# skipLibCheck and import both entry points, so a broken build, a missing file or a declaration
# that needs a package the consumer doesn't have fails here rather than after `npm publish`.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

cd "$root"
bun run build >/dev/null
npm pack --silent --pack-destination "$tmp" >/dev/null

cd "$tmp"
echo '{ "type": "module" }' >package.json
bun add ./structured-context-map-views-*.tgz react react-dom structured-context typescript @types/react @types/react-dom @types/node >/dev/null

cat >consumer.tsx <<'EOF2'
import {
  FilterViewControls,
  type FilterViewOptions,
  MapView,
  MapViewControls,
  type MapViewDefinition,
  mapViewsForSchema,
  type ParameterValues,
  parseMapViewDefinition,
  resolveFilterViewSelection,
  selectionFilter,
  useStickyValue,
} from 'structured-context-map-views';
import {
  type LoadMapViewSpaceOptions,
  loadMapViewDefinitions,
  loadMapViewSpace,
} from 'structured-context-map-views/node';
import 'structured-context-map-views/styles.css';

declare const graph: Parameters<typeof MapView>[0]['graph'];
declare const values: ParameterValues;
const definitions: MapViewDefinition[] = loadMapViewDefinitions({ spaces: [] });
const [definition] = mapViewsForSchema(definitions, 'sctx://core/strategy_general');
parseMapViewDefinition('inline', '{}');
export const element = (
  <>
    <MapViewControls definition={definition!} values={values} onChange={() => {}} />
    <FilterViewControls parameters={[]} values={{}} mode="filter" onChange={() => {}} onModeChange={() => {}} />
    <MapView definition={definition!} graph={graph} values={values} onNodeSelect={() => {}} />
  </>
);
export const filter = selectionFilter(definition!, values);
export const selection = resolveFilterViewSelection(definition, []);
export const loader = loadMapViewSpace;
export const filterOpts: FilterViewOptions = { filterMode: 'highlight' };
export const loadOpts: LoadMapViewSpaceOptions = { ...filterOpts, regionFilter: filter };
export const stickyHook = useStickyValue;
EOF2
echo '{ "compilerOptions": { "strict": true, "module": "esnext", "moduleResolution": "bundler", "target": "es2022", "jsx": "react-jsx", "noEmit": true, "skipLibCheck": false, "types": ["node"] }, "include": ["consumer.tsx", "*.d.ts"] }' >tsconfig.json
echo 'declare module "*.css";' >css.d.ts
node_modules/.bin/tsc -p .

cat >smoke.mjs <<'EOF2'
import { loadMapViewDefinitions } from 'structured-context-map-views/node';
import { MapView, parseMapViewDefinition } from 'structured-context-map-views';
const ids = loadMapViewDefinitions({ spaces: [] }, { configDir: process.cwd() }).map((d) => d.id);
if (!ids.includes('sctx-map-view://core/strategy-tree')) throw new Error(`bundled definitions missing: ${ids}`);
if (typeof MapView !== 'function' || typeof parseMapViewDefinition !== 'function') throw new Error('root exports missing');
EOF2
bun smoke.mjs
# The bin runs against a space in an empty project.
mkdir space && echo '{ "spaces": [{ "name": "smoke", "path": "space", "schema": "strategy_general.json" }] }' >.sctx.json
printf -- '---\ntype: vision\n---\n# Smoke\n' >space/smoke.md
node_modules/.bin/structured-context-map-views export smoke >out.json || { cat out.json; exit 1; }
bun -e 'const d = JSON.parse(await Bun.file("out.json").text()); if (d.space !== "smoke" || !d.graph || !d.validation || !Array.isArray(d.definitions)) throw new Error("export output incomplete")'
# The artifact page pins this package's version and the host entry it loads is shipped.
version=$(node -p 'require("./node_modules/structured-context-map-views/package.json").version')
grep -q "structured-context-map-views@$version/dist/artifact.js" node_modules/structured-context-map-views/dist/artifact.html
test -f node_modules/structured-context-map-views/dist/artifact.js
echo "package ok"
