import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Where `start-server.ts` writes the fixture workspace, so tests can edit its files while the server runs. */
export const FIXTURE_ROOT = join(tmpdir(), 'mv-nav-e2e');
