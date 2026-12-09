import { cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where `start-server.ts` copies the fixture workspace, so tests can edit its files while the server runs. */
export const FIXTURE_ROOT = join(tmpdir(), 'mv-nav-e2e');

/**
 * Copies the fixture workspace (two spaces sharing a schema, with map view definitions) to `root`,
 * replacing anything there, and returns its config file. Tests edit the copy, never the checked-in files.
 */
export function copyFixtureWorkspace(root: string): string {
  rmSync(root, { recursive: true, force: true });
  cpSync(fileURLToPath(new URL('./workspace', import.meta.url)), root, { recursive: true });
  return join(root, '.sctx.json');
}
