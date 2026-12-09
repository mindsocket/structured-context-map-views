import { isAbsolute, relative, resolve } from 'node:path';
import {
  type Config,
  createSpaceContext,
  type ReadSpaceResult,
  readSpace,
  refreshReadResult,
  resolveConfigPath,
  type SpaceContext,
} from 'structured-context/api';
import { mapViewDefinitionFolders } from 'structured-context-map-views/node';
import type { ViteDevServer } from 'vite';
import { SOURCES_CHANGED_EVENT } from '../sources-changed';

export type LiveSpace = { context: SpaceContext; readResult: ReadSpaceResult };

/** Bursts of changes, such as an editor's save, settle for this long before the browser is told. */
const SETTLE_MS = 100;

/**
 * Keeps each space the server has served, read once and kept current as its files change, and tells the
 * browser to fetch again after any change. A changed file inside a space is re-read on its own. A change to
 * the config file reads every space again in full, and a change to a schema file or a single-file space's
 * file reads the spaces using it again. Definitions are read on every request, so a change to them only
 * tells the browser. Files the config includes and schemas a schema references are not watched.
 */
export function liveSpaces(server: ViteDevServer): (spaceName: string, config: Config) => Promise<LiveSpace> {
  const spaces = new Map<string, Promise<LiveSpace>>();
  const sources = new Map<string, { space: string; schema: string }>();
  const changedFiles = new Map<string, Set<string>>();
  const watched = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const forget = (name: string) => {
    spaces.delete(name);
    changedFiles.delete(name);
  };

  server.watcher.on('all', (_event, path) => {
    if (![...watched].some((root) => !outside(root, path))) return;
    if (path === resolveConfigPath().path) {
      for (const name of sources.keys()) forget(name);
    }
    for (const [name, { space, schema }] of sources) {
      if (path === schema || path === space) forget(name);
      else if (spaces.has(name) && !outside(space, path)) {
        const files = changedFiles.get(name) ?? new Set();
        files.add(relative(space, path).replace(/\\/g, '/'));
        changedFiles.set(name, files);
      }
    }
    clearTimeout(timer);
    timer = setTimeout(() => server.ws.send({ type: 'custom', event: SOURCES_CHANGED_EVENT }), SETTLE_MS);
  });

  const watch = (paths: string[]) => {
    const added = paths.filter((path) => !watched.has(path));
    for (const path of added) watched.add(path);
    if (added.length > 0) server.watcher.add(added);
  };

  return (name, config) => {
    let space = spaces.get(name);
    const files = changedFiles.get(name);
    if (!space) {
      const context = createSpaceContext(name, config);
      const paths = { space: resolve(context.space.path), schema: context.resolvedSchemaPath };
      sources.set(name, paths);
      watch([resolveConfigPath().path, paths.space, paths.schema, ...mapViewDefinitionFolders(config)]);
      space = readSpace(context).then((readResult) => ({ context, readResult }));
    } else if (files) {
      changedFiles.delete(name);
      space = space.then(async ({ context, readResult }) => ({
        context,
        readResult: await refreshReadResult(context, readResult, [...files]),
      }));
    } else {
      return space;
    }
    const pending = space;
    spaces.set(name, pending);
    // A failed read or refresh leaves nothing kept, so the next request reads the space in full.
    pending.catch(() => spaces.get(name) === pending && forget(name));
    return pending;
  };
}

/** Whether `path` is neither `root` nor inside it. */
function outside(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel.startsWith('..') || isAbsolute(rel);
}
