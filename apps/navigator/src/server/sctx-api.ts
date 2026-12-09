import type { IncomingMessage, ServerResponse } from 'node:http';
import { sep } from 'node:path';
import { createSpaceContext, loadConfig, SctxError } from 'structured-context/api';
import { loadMapViewDefinitions, mapViewSourcePaths } from 'structured-context-map-views/node';
import type { Plugin, ViteDevServer } from 'vite';
import { SOURCES_CHANGED_EVENT } from '../sources-changed';
import { loadSpace } from './load-space';
import { validateForOverlay } from './validate-space';

/**
 * Dev-server middleware serving structured-context spaces and map view definitions to the
 * browser as JSON. Everything is re-read on every request; when a file a served space is read from
 * changes, the browser is told so it can fetch again.
 */
export function sctxApi(): Plugin {
  return {
    name: 'structured-context-api',
    configureServer(server) {
      const watchSources = sourceWatcher(server);
      server.middlewares.use('/api/spaces', (req, res) => {
        handle(req, res, watchSources).catch((err) => sendError(res, err));
      });
      server.middlewares.use('/api/validation', (req, res) => {
        validation(req, res).catch((err) => sendError(res, err));
      });
      server.middlewares.use('/api/map-views', (_req, res) => {
        try {
          const errors: { path: string; message: string }[] = [];
          const definitions = loadMapViewDefinitions(loadConfig(), { onError: (e) => errors.push(e) });
          sendJson(res, 200, { definitions, errors });
        } catch (err) {
          sendError(res, err);
        }
      });
    },
  };
}

/** Bursts of changes, such as an editor's save, settle for this long before the browser is told. */
const SETTLE_MS = 100;

/**
 * Adds paths to the dev server's file watcher and notifies the browser when anything under them changes.
 * Paths stay watched for the server's lifetime, so every space shown since it started refreshes.
 */
function sourceWatcher(server: ViteDevServer): (paths: string[]) => void {
  const watched = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  server.watcher.on('all', (_event, path) => {
    if (![...watched].some((root) => path === root || path.startsWith(root + sep))) return;
    clearTimeout(timer);
    timer = setTimeout(() => server.ws.send({ type: 'custom', event: SOURCES_CHANGED_EVENT }), SETTLE_MS);
  });
  return (paths) => {
    const added = paths.filter((path) => !watched.has(path));
    for (const path of added) watched.add(path);
    if (added.length > 0) server.watcher.add(added);
  };
}

async function handle(req: IncomingMessage, res: ServerResponse, watchSources: (paths: string[]) => void) {
  // Mounted at /api/spaces, so req.url is "/" or "/<space>".
  const url = new URL(req.url ?? '/', 'http://localhost');
  const spaceName = decodeURIComponent(url.pathname.slice(1));
  const config = loadConfig();

  if (!spaceName) {
    sendJson(
      res,
      200,
      config.spaces.map((space) => ({ name: space.name })),
    );
    return;
  }

  try {
    const context = createSpaceContext(spaceName, config);
    watchSources(mapViewSourcePaths(context));
    sendJson(res, 200, await loadSpace(context));
  } catch (err) {
    if (err instanceof SctxError && err.code === 'E_SPACE_NOT_FOUND') {
      sendJson(res, 404, { error: err.message });
      return;
    }
    throw err;
  }
}

/** `/api/validation?space=<name>`: the validation results of a space that attach to nodes. */
async function validation(req: IncomingMessage, res: ServerResponse) {
  const spaceName = new URL(req.url ?? '/', 'http://localhost').searchParams.get('space');
  if (!spaceName) {
    sendJson(res, 400, { error: 'Missing "space" parameter' });
    return;
  }
  try {
    sendJson(res, 200, await validateForOverlay(spaceName, loadConfig()));
  } catch (err) {
    if (err instanceof SctxError && err.code === 'E_SPACE_NOT_FOUND') {
      sendJson(res, 404, { error: err.message });
      return;
    }
    throw err;
  }
}

function sendError(res: ServerResponse, err: unknown) {
  sendJson(res, 500, { error: String(err instanceof Error ? err.message : err) });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}
