import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadConfig, SctxError } from 'structured-context/api';
import { loadMapViewDefinitions } from 'structured-context-map-views/node';
import type { Plugin } from 'vite';
import { loadSpace } from './load-space';
import { validateForOverlay } from './validate-space';

/**
 * Dev-server middleware serving structured-context spaces and map view definitions to the
 * browser as JSON. Definitions are re-read on every request, so edits show on reload.
 */
export function sctxApi(): Plugin {
  return {
    name: 'structured-context-api',
    configureServer(server) {
      server.middlewares.use('/api/spaces', (req, res) => {
        handle(req, res).catch((err) => sendError(res, err));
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

async function handle(req: IncomingMessage, res: ServerResponse) {
  // Mounted at /api/spaces, so req.url is "/" or "/<space>", optionally with query parameters.
  const url = new URL(req.url ?? '/', 'http://localhost');
  const spaceName = decodeURIComponent(url.pathname.slice(1));
  const filter = url.searchParams.get('filter') || undefined;
  const filterView = url.searchParams.get('filterView') || undefined;
  const rawMode = url.searchParams.get('filterMode');
  if (rawMode !== null && rawMode !== 'filter' && rawMode !== 'highlight') {
    sendJson(res, 400, { error: `Invalid filterMode "${rawMode}". Expected "filter" or "highlight".` });
    return;
  }
  const filterMode = rawMode ?? undefined;

  const filterParams: Record<string, string[]> = {};
  for (const [key, raw] of url.searchParams) {
    if (!key.startsWith('fp.')) continue;
    const paramName = key.slice(3);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      sendJson(res, 400, { error: `Invalid JSON for filter parameter "${paramName}".` });
      return;
    }
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
      sendJson(res, 400, { error: `Filter parameter "${paramName}" must be a JSON array of strings.` });
      return;
    }
    filterParams[paramName] = parsed;
  }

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
    const data = await loadSpace(spaceName, config, {
      filter,
      filterView,
      filterMode,
      ...(Object.keys(filterParams).length > 0 ? { filterParams } : {}),
    });
    sendJson(res, 200, data);
  } catch (err) {
    if (err instanceof SctxError && err.code === 'E_SPACE_NOT_FOUND') {
      sendJson(res, 404, { error: err.message });
      return;
    }
    if (err instanceof SctxError && (err.code === 'E_INVALID_OPTIONS' || err.code === 'E_CONFIG_INVALID')) {
      sendJson(res, 400, { error: err.message });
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
