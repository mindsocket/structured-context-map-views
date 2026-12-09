import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadConfig, SctxError } from 'structured-context/api';
import { loadMapViewDefinitions } from 'structured-context-map-views/node';
import type { Plugin } from 'vite';
import { liveSpaces } from './live-spaces';
import { loadSpace } from './load-space';
import { validateForOverlay } from './validate-space';

/**
 * Dev-server middleware serving structured-context spaces and map view definitions to the
 * browser as JSON, keeping the spaces it serves current as their files change (`liveSpaces`).
 */
export function sctxApi(): Plugin {
  return {
    name: 'structured-context-api',
    configureServer(server) {
      const liveSpace = liveSpaces(server);
      server.middlewares.use('/api/spaces', (req, res) => {
        handle(req, res, liveSpace).catch((err) => sendError(res, err));
      });
      server.middlewares.use('/api/validation', (req, res) => {
        validation(req, res, liveSpace).catch((err) => sendError(res, err));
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

async function handle(req: IncomingMessage, res: ServerResponse, liveSpace: ReturnType<typeof liveSpaces>) {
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
    sendJson(res, 200, await loadSpace(await liveSpace(spaceName, config)));
  } catch (err) {
    if (err instanceof SctxError && err.code === 'E_SPACE_NOT_FOUND') {
      sendJson(res, 404, { error: err.message });
      return;
    }
    throw err;
  }
}

/** `/api/validation?space=<name>`: the validation results of a space that attach to nodes. */
async function validation(req: IncomingMessage, res: ServerResponse, liveSpace: ReturnType<typeof liveSpaces>) {
  const spaceName = new URL(req.url ?? '/', 'http://localhost').searchParams.get('space');
  if (!spaceName) {
    sendJson(res, 400, { error: 'Missing "space" parameter' });
    return;
  }
  try {
    sendJson(res, 200, await validateForOverlay(await liveSpace(spaceName, loadConfig())));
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
