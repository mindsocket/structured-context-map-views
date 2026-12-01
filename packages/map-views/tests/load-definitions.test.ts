import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Config } from 'structured-context/api';
import { loadMapViewDefinitions } from '../src/node';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'map-views-'));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, text: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}
const definition = (id: string) =>
  `{ $id: '${id}', schema: 'sctx://x', regions: [{ id: 'main', layout: { type: 'tree' } }] }`;
const noSpaces: Config = { spaces: [] };
// A config folder with nothing in it, so only the library's definitions are found.
const bundled = () => loadMapViewDefinitions(noSpaces, { configDir: join(root, 'empty') }).map((d) => d.id);
const ids = (config: Config, configDir = join(root, 'config')) =>
  loadMapViewDefinitions(config, { configDir }).map((d) => d.id);

describe('loadMapViewDefinitions', () => {
  test('finds bundled, plugin and config folder definitions', () => {
    write('config/.sctx/plugins/sctx-conventional/map-views/a.json5', definition('sctx-map-view://conventional/a'));
    write('config/.sctx/plugins/sctx-declared/package.json', JSON.stringify({ sctx: { 'map-views': 'views' } }));
    write('config/.sctx/plugins/sctx-declared/views/b.json5', definition('sctx-map-view://declared/b'));
    write('config/.sctx/map-views/c.json5', definition('sctx-map-view://c'));
    expect(ids(noSpaces)).toEqual([
      ...bundled(),
      'sctx-map-view://conventional/a',
      'sctx-map-view://declared/b',
      'sctx-map-view://c',
    ]);
  });

  test('includes plugins named by a space and the folders of included configs', () => {
    write('included/node_modules/sctx-named/map-views/a.json5', definition('sctx-map-view://named/a'));
    write('included/.sctx/map-views/b.json5', definition('sctx-map-view://b'));
    const config: Config = {
      spaces: [
        {
          name: 's',
          path: '.',
          sourceDir: join(root, 'included'),
          plugins: { named: {} },
        },
      ],
    };
    expect(ids(config)).toEqual([...bundled(), 'sctx-map-view://named/a', 'sctx-map-view://b']);
  });

  test.each([
    ['config/.sctx/map-views/a.json5', 'sctx-map-view://core/a', /Use the form "sctx-map-view:\/\/<name>"/],
    [
      'config/.sctx/plugins/sctx-p/map-views/a.json5',
      'sctx-map-view://a',
      /Use the form "sctx-map-view:\/\/p\/<name>"/,
    ],
    [
      'config/.sctx/plugins/sctx-p/map-views/a.json5',
      'sctx-map-view://q/a',
      /Use the form "sctx-map-view:\/\/p\/<name>"/,
    ],
    ['config/.sctx/plugins/sctx-core/map-views/a.json5', 'sctx-map-view://core/a', /namespace violation/],
  ])('rejects %s with $id %s', (path, id, message) => {
    write(path, definition(id));
    expect(() => ids(noSpaces)).toThrow(message);
  });

  test('rejects two definitions with the same id', () => {
    write('config/.sctx/map-views/a.json5', definition('sctx-map-view://a'));
    write('included/.sctx/map-views/a.json5', definition('sctx-map-view://a'));
    const config: Config = { spaces: [{ name: 's', path: '.', sourceDir: join(root, 'included') }] };
    expect(() => ids(config)).toThrow(/"sctx-map-view:\/\/a" is defined by both/);
  });

  test('with onError, reports invalid definitions and still loads valid ones', () => {
    write('config/.sctx/map-views/bad.json5', '{ $id: "sctx-map-view://bad", regions: [] }');
    write('config/.sctx/map-views/good.json5', definition('sctx-map-view://good'));
    const errors: { path: string; message: string }[] = [];
    const loaded = loadMapViewDefinitions(noSpaces, {
      configDir: join(root, 'config'),
      onError: (e) => errors.push(e),
    });
    expect(loaded.map((d) => d.id)).toEqual([...bundled(), 'sctx-map-view://good']);
    expect(errors).toHaveLength(1);
    expect(errors[0]!.path).toEndWith('bad.json5');
  });
});
