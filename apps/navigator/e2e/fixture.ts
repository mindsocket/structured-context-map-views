import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Where `start-server.ts` writes the fixture workspace, so tests can edit its files while the server runs. */
export const FIXTURE_ROOT = join(tmpdir(), 'mv-nav-e2e');

/**
 * Writes a workspace of two spaces sharing a schema, with map view definitions, to `root` (replacing
 * anything there), and returns its config file.
 */
export function writeFixtureWorkspace(root: string): string {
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

  return join(root, '.sctx.json');
}
