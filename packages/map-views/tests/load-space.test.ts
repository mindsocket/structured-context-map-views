import { describe, expect, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSpaceContext } from 'structured-context/api';
import { loadMapViewSpace } from '../src/node';

describe('loadMapViewSpace', () => {
  test('composes region filter and parameterised filter view in filter and highlight modes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mv-load-space-'));
    try {
      const schemaPath = join(dir, 'schema.json');
      writeFileSync(
        schemaPath,
        JSON.stringify({
          $id: 'sctx://mv-load',
          $metadata: {
            hierarchy: { levels: ['goal', 'task'] },
            views: {
              byGoal: {
                expression: "SELECT descendants WHERE resolvedType='goal' and $matchesIfSet(id, $goal)",
                parameters: { goal: { nodeOf: 'goal', title: 'Goal' } },
              },
            },
          },
          oneOf: [
            { type: 'object', properties: { type: { const: 'goal' }, title: { type: 'string' } }, required: ['type'] },
            {
              type: 'object',
              properties: { type: { const: 'task' }, title: { type: 'string' }, parent: { type: 'string' } },
              required: ['type'],
            },
          ],
        }),
      );
      writeFileSync(join(dir, 'g1.md'), '---\ntype: goal\ntitle: Growth\n---\n');
      writeFileSync(join(dir, 'g2.md'), '---\ntype: goal\ntitle: Trust\n---\n');
      writeFileSync(join(dir, 't1.md'), '---\ntype: task\ntitle: Ship\nparent: "[[g1]]"\n---\n');
      writeFileSync(join(dir, 't2.md'), '---\ntype: task\ntitle: Audit\nparent: "[[g2]]"\n---\n');

      const context = createSpaceContext(
        'test',
        {
          spaces: [
            {
              name: 'test',
              path: dir,
              schema: schemaPath,
              views: { tasksOnly: { expression: "WHERE resolvedType='task'" } },
            },
          ],
        },
        { configDir: dir },
      );

      // Filter mode: filterView traverses from goal -> descendant task before intersecting with regionFilter (tasksOnly).
      const filtered = await loadMapViewSpace(context, {
        regionFilter: 'tasksOnly',
        filterView: 'byGoal',
        filterParams: { goal: ['g1.md'] },
        filterMode: 'filter',
      });
      expect(filtered.schemaId).toBe('sctx://mv-load');
      expect([...filtered.graph.nodes.keys()].map(String)).toEqual(['t1.md']);
      expect(filtered.highlighted).toBeUndefined();
      expect(filtered.availableFilterViews).toEqual(['byGoal', 'tasksOnly']);
      expect(filtered.filterParameters?.map((p) => p.name)).toEqual(['goal']);

      // Highlight mode with no declared parameters set leaves no nodes highlighted (even with an unrelated key).
      const unhighlighted = await loadMapViewSpace(context, {
        regionFilter: 'tasksOnly',
        filterView: 'byGoal',
        filterParams: { unrelated: ['x'] },
        filterMode: 'highlight',
      });
      expect([...unhighlighted.graph.nodes.keys()].map(String).sort()).toEqual(['t1.md', 't2.md']);
      expect(unhighlighted.highlighted).toBeUndefined();

      // Highlight mode with a declared parameter set highlights matches without dropping region nodes.
      const highlighted = await loadMapViewSpace(context, {
        regionFilter: 'tasksOnly',
        filterView: 'byGoal',
        filterParams: { goal: ['g1.md'] },
        filterMode: 'highlight',
      });
      expect([...highlighted.graph.nodes.keys()].map(String).sort()).toEqual(['t1.md', 't2.md']);
      expect([...(highlighted.highlighted ?? [])].map(String).sort()).toEqual(['g1.md', 't1.md']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
