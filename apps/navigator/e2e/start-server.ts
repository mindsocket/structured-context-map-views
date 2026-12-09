/**
 * Starts the Navigator Vite dev server against a temporary fixture workspace so Playwright runs are
 * isolated from the developer's own `SCTX_CONFIG`.
 */
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { FIXTURE_ROOT, writeFixtureWorkspace } from './fixture';

process.env.SCTX_CONFIG = writeFixtureWorkspace(FIXTURE_ROOT);

const navigatorRoot = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({
  root: navigatorRoot,
  server: { host: '127.0.0.1', port: 4179, strictPort: true },
});

const cleanup = async () => {
  await server.close();
  rmSync(FIXTURE_ROOT, { recursive: true, force: true });
  process.exit(0);
};
process.on('SIGINT', () => void cleanup());
process.on('SIGTERM', () => void cleanup());

await server.listen();
server.printUrls();
