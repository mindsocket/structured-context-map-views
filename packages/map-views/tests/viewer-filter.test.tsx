import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { exportSpaceGraph } from 'structured-context/api';
import { spaceGraphFrom } from 'structured-context/browser';
import { MapView } from '../src/components/MapView';
import { evaluateFilterView } from '../src/components/useFilterView';
import { parseMapViewDefinition } from '../src/core/definition';
import type { SpaceSnapshot } from '../src/core/space-snapshot';
import { Viewer } from '../src/viewer/Viewer';
import { makeHierarchy, makeLevel, makeParentRef, makeSpaceNode } from './builders';

const VIEWS = {
  byGoal: {
    expression: "SELECT descendants WHERE resolvedType='goal' and $matchesIfSet(id, $goal)",
    parameters: { goal: { nodeOf: 'goal', title: 'Goal' } },
  },
  tasksOnly: { expression: "WHERE resolvedType='task'" },
};

const hierarchy = makeHierarchy([makeLevel('goal'), makeLevel('task')]);

const graphData = exportSpaceGraph(
  [
    makeSpaceNode('g1.md', 'goal'),
    makeSpaceNode('g2.md', 'goal'),
    makeSpaceNode('t1.md', 'task', {}, undefined, [makeParentRef('g1.md')]),
    makeSpaceNode('t2.md', 'task', {}, undefined, [makeParentRef('g2.md')]),
  ],
  { hierarchy, hierarchies: [hierarchy] },
  { views: VIEWS },
);

const graph = spaceGraphFrom(graphData);

describe('browser filter evaluation', () => {
  test('evaluateFilterView applies filter mode, highlight mode, and skips highlight without chosen parameters', async () => {
    const filtered = await evaluateFilterView(graph, graphData.views, {
      filterView: 'byGoal',
      filterParams: { goal: ['g1.md'] },
      filterMode: 'filter',
    });
    expect([...filtered.graph.nodes.keys()].map(String).sort()).toEqual(['g1.md', 't1.md']);
    expect(filtered.highlighted).toBeUndefined();
    expect(filtered.filterParameters.map((p) => p.name)).toEqual(['goal']);

    // Highlight mode with no declared parameter chosen leaves highlighted undefined.
    const skipped = await evaluateFilterView(graph, graphData.views, {
      filterView: 'byGoal',
      filterParams: { goal: [], unrelated: ['x'] },
      filterMode: 'highlight',
    });
    expect([...skipped.graph.nodes.keys()].map(String).sort()).toEqual(['g1.md', 'g2.md', 't1.md', 't2.md']);
    expect(skipped.highlighted).toBeUndefined();

    // Highlight mode with a parameter chosen keeps all nodes and returns highlighted ids.
    const highlighted = await evaluateFilterView(graph, graphData.views, {
      filterView: 'byGoal',
      filterParams: { goal: ['g1.md'] },
      filterMode: 'highlight',
    });
    expect([...highlighted.graph.nodes.keys()].map(String).sort()).toEqual(['g1.md', 'g2.md', 't1.md', 't2.md']);
    expect([...(highlighted.highlighted ?? [])].map(String).sort()).toEqual(['g1.md', 't1.md']);

    // Parameterless filter view in highlight mode highlights immediately without waiting for parameters.
    const parameterless = await evaluateFilterView(graph, graphData.views, {
      filterView: 'tasksOnly',
      filterMode: 'highlight',
    });
    expect([...(parameterless.highlighted ?? [])].map(String).sort()).toEqual(['t1.md', 't2.md']);
  });

  test('MapView does not render unfiltered nodes synchronously when select.filter is set', () => {
    const filteredDef = parseMapViewDefinition(
      'tasks-only',
      `{ $id: 'sctx-map-view://tasks-only', regions: [{ id: 'main', select: { filter: 'tasksOnly' }, layout: { type: 'tree' } }] }`,
    );
    const html = renderToStaticMarkup(
      createElement(MapView, { definition: filteredDef, graph, views: graphData.views }),
    );
    expect(html).not.toContain('data-node-id=');
  });

  test('Viewer renders FilterViewControls, flags missing default views, and withholds unfiltered nodes in filter mode', () => {
    const missingDef = parseMapViewDefinition(
      'missing',
      `{ $id: 'sctx-map-view://missing', filterView: { name: 'doesNotExist' }, regions: [{ id: 'main', layout: { type: 'tree' } }] }`,
    );
    const missingSnapshot: SpaceSnapshot = {
      space: 'demo',
      schemaId: 'sctx://demo',
      graph: graphData,
      validation: { issues: [] },
      definitions: [missingDef],
    };
    const missingHtml = renderToStaticMarkup(createElement(Viewer, { spaces: [missingSnapshot] }));
    expect(missingHtml).toContain('Filter view &quot;doesNotExist&quot; is not defined in this space or its schema.');
    expect(missingHtml).toContain('value="byGoal"');
    expect(missingHtml).toContain('value="tasksOnly"');
    expect(missingHtml).toContain('data-node-id=');

    const activeFilterDef = parseMapViewDefinition(
      'filtered',
      `{ $id: 'sctx-map-view://filtered', filterView: { name: 'tasksOnly', mode: 'filter' }, regions: [{ id: 'main', layout: { type: 'tree' } }] }`,
    );
    const filteredHtml = renderToStaticMarkup(
      createElement(Viewer, { spaces: [{ ...missingSnapshot, definitions: [activeFilterDef] }] }),
    );
    expect(filteredHtml).not.toContain('data-node-id=');
  });
});
