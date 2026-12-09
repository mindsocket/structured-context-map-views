/**
 * Starts the Navigator Vite dev server against a temporary fixture workspace so Playwright runs are
 * isolated from the developer's own `SCTX_CONFIG`.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { FIXTURE_ROOT } from './fixture-root';

function createFixtureWorkspace(): string {
  const root = FIXTURE_ROOT;
  rmSync(root, { recursive: true, force: true });
  const spaceA = join(root, 'space-a');
  const spaceB = join(root, 'space-b');
  const mapViewsDir = join(root, '.sctx', 'map-views');
  mkdirSync(spaceA, { recursive: true });
  mkdirSync(spaceB, { recursive: true });
  mkdirSync(mapViewsDir, { recursive: true });

  const schemaPath = join(root, 'e2e_schema.json');
  writeFileSync(
    schemaPath,
    JSON.stringify(
      {
        $id: 'sctx://e2e-nav',
        $metadata: {
          hierarchy: { levels: ['goal', 'task'] },
          views: {
            byGoal: {
              expression: "SELECT descendants WHERE resolvedType='goal' and $matchesIfSet(id, $goal)",
              parameters: { goal: { nodeOf: 'goal', title: 'Goal' } },
            },
            activeOnly: {
              expression: "WHERE status='active'",
            },
          },
        },
        oneOf: [
          {
            type: 'object',
            properties: {
              type: { const: 'goal' },
              title: { type: 'string' },
              status: { type: 'string' },
            },
            required: ['type'],
          },
          {
            type: 'object',
            properties: {
              type: { const: 'task' },
              title: { type: 'string' },
              status: { type: 'string' },
              parent: { type: 'string' },
            },
            required: ['type'],
          },
        ],
      },
      null,
      2,
    ),
  );

  writeFileSync(join(spaceA, 'g1.md'), '---\ntype: goal\ntitle: Growth\nstatus: active\n---\n');
  writeFileSync(join(spaceA, 'g2.md'), '---\ntype: goal\ntitle: Trust\nstatus: paused\n---\n');
  writeFileSync(join(spaceA, 't1.md'), '---\ntype: task\ntitle: Ship\nstatus: active\nparent: "[[g1]]"\n---\n');
  writeFileSync(join(spaceA, 't2.md'), '---\ntype: task\ntitle: Audit\nstatus: paused\nparent: "[[g2]]"\n---\n');

  writeFileSync(join(spaceB, 'g3.md'), '---\ntype: goal\ntitle: Retention\nstatus: active\n---\n');
  writeFileSync(join(spaceB, 't3.md'), '---\ntype: task\ntitle: Reduce churn\nstatus: active\nparent: "[[g3]]"\n---\n');

  writeFileSync(
    join(root, '.sctx.json'),
    JSON.stringify(
      {
        spaces: [
          { name: 'space-a', path: spaceA, schema: schemaPath },
          { name: 'space-b', path: spaceB, schema: schemaPath },
        ],
      },
      null,
      2,
    ),
  );

  const schemaUrl =
    'https://raw.githubusercontent.com/mindsocket/structured-context-map-views/main/schemas/generated/latest/definition.json';

  writeFileSync(
    join(mapViewsDir, 'e2e-tree.json5'),
    JSON.stringify({
      $schema: schemaUrl,
      $id: 'sctx-map-view://e2e-tree',
      title: 'E2E tree',
      schema: 'sctx://e2e-nav',
      filterView: { name: 'byGoal', mode: 'highlight' },
      regions: [{ id: 'main', layout: { type: 'tree', orientation: 'horizontal' } }],
    }),
  );

  writeFileSync(
    join(mapViewsDir, 'e2e-tasks-only.json5'),
    JSON.stringify({
      $schema: schemaUrl,
      $id: 'sctx-map-view://e2e-tasks-only',
      title: 'Tasks only',
      schema: 'sctx://e2e-nav',
      regions: [
        {
          id: 'main',
          select: { filter: "WHERE resolvedType='task'" },
          layout: { type: 'tree', orientation: 'horizontal' },
        },
      ],
    }),
  );

  writeFileSync(
    join(mapViewsDir, 'e2e-missing-filter.json5'),
    JSON.stringify({
      $schema: schemaUrl,
      $id: 'sctx-map-view://e2e-missing-filter',
      title: 'Missing filter view',
      schema: 'sctx://e2e-nav',
      filterView: { name: 'doesNotExist', mode: 'highlight' },
      regions: [{ id: 'main', layout: { type: 'tree', orientation: 'horizontal' } }],
    }),
  );

  return root;
}

const fixtureDir = createFixtureWorkspace();
process.env.SCTX_CONFIG = join(fixtureDir, '.sctx.json');

const navigatorRoot = fileURLToPath(new URL('..', import.meta.url));
const server = await createServer({
  root: navigatorRoot,
  server: { host: '127.0.0.1', port: 4179, strictPort: true },
});

const cleanup = async () => {
  await server.close();
  rmSync(fixtureDir, { recursive: true, force: true });
  process.exit(0);
};
process.on('SIGINT', () => void cleanup());
process.on('SIGTERM', () => void cleanup());

await server.listen();
server.printUrls();
