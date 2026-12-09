import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig } from 'structured-context/api';
import type { ViteDevServer } from 'vite';
import { writeFixtureWorkspace } from '../e2e/fixture';
import { liveSpaces } from '../src/server/live-spaces';

const root = mkdtempSync(join(tmpdir(), 'mv-nav-live-'));
const configPath = writeFixtureWorkspace(root);
const previousConfig = process.env.SCTX_CONFIG;
beforeAll(() => {
  process.env.SCTX_CONFIG = configPath;
});
afterAll(() => {
  // Assigning `undefined` would store the string "undefined".
  if (previousConfig === undefined) delete process.env.SCTX_CONFIG;
  else process.env.SCTX_CONFIG = previousConfig;
  rmSync(root, { recursive: true, force: true });
});

/** The parts of Vite's dev server `liveSpaces` uses, with file changes reported by hand. */
function fakeServer() {
  const watcher = Object.assign(new EventEmitter(), { add: () => {} });
  return { server: { watcher, ws: { send: () => {} } } as unknown as ViteDevServer, watcher };
}

const titleOf = (space: Awaited<ReturnType<ReturnType<typeof liveSpaces>>>, file: string) =>
  space.readResult.nodes.find((node) => node.id === file)?.title;

describe('liveSpaces', () => {
  test('re-reads only the changed file in a kept space, and reads the space again in full when its schema or the config changes', async () => {
    const { server, watcher } = fakeServer();
    const liveSpace = liveSpaces(server);
    const first = await liveSpace('space-a', loadConfig());

    const retitle = (file: string, from: string, to: string) => {
      const path = join(root, 'space-a', file);
      writeFileSync(path, readFileSync(path, 'utf8').replace(`title: ${from}`, `title: ${to}`));
      return path;
    };
    // Only t1's change is reported, so t2's stays unread until the space is read in full.
    watcher.emit('all', 'change', retitle('t1.md', 'Ship', 'Launch'));
    retitle('t2.md', 'Audit', 'Review');
    const refreshed = await liveSpace('space-a', loadConfig());
    expect(refreshed.context).toBe(first.context);
    expect(titleOf(refreshed, 't1.md')).toBe('Launch');
    expect(titleOf(refreshed, 't2.md')).toBe('Audit');

    watcher.emit('all', 'change', refreshed.context.resolvedSchemaPath);
    const afterSchema = await liveSpace('space-a', loadConfig());
    expect(afterSchema.context).not.toBe(refreshed.context);
    expect(titleOf(afterSchema, 't2.md')).toBe('Review');

    watcher.emit('all', 'change', configPath);
    const afterConfig = await liveSpace('space-a', loadConfig());
    expect(afterConfig.context).not.toBe(afterSchema.context);
  });
});
