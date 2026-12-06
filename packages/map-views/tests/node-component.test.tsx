import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SpaceNode } from 'structured-context/api';
import { MapView } from '../src/components/MapView';
import { loadMapViewDefinitions } from '../src/node';
import { fixtureGraph } from './fixture-graph';
import sample from './fixtures/launch-playbook.json';

const graph = fixtureGraph(sample);
const definitions = loadMapViewDefinitions({ spaces: [] }, { configDir: '/nonexistent' });
const definition = definitions.find((d) => d.id === 'sctx-map-view://core/tree');
if (!definition) throw new Error('Expected bundled tree definition sctx-map-view://core/tree');

describe('node components', () => {
  test('every card carries the id of a node in the graph, repeats included', () => {
    const html = renderToStaticMarkup(createElement(MapView, { definition, graph, values: {} }));
    const ids = [...html.matchAll(/data-node-id="([^"]*)"/g)].map((m) => m[1]!.replaceAll('&amp;', '&'));
    expect(ids.length).toBe([...html.matchAll(/role="button"/g)].length);
    expect(ids.length).toBeGreaterThan(new Set(ids).size);
    expect(html).not.toContain('data-highlighted');
    for (const id of ids) expect(graph.nodes.has(id as SpaceNode['id'])).toBe(true);
  });

  test('marks highlighted and dimmed cards when highlighted is passed', () => {
    const targetId = graph.hierarchyRoots[0]!.id;
    const html = renderToStaticMarkup(
      createElement(MapView, { definition, graph, values: {}, highlighted: new Set([targetId]) }),
    );
    const pairs = [...html.matchAll(/data-node-id="([^"]*)"[^>]*data-highlighted="(true|false)"/g)].map((m) => [
      m[1]!.replaceAll('&amp;', '&'),
      m[2],
    ]);
    expect(pairs.length).toBe([...html.matchAll(/role="button"/g)].length);
    const matched = pairs.filter(([id]) => id === targetId);
    const others = pairs.filter(([id]) => id !== targetId);
    expect(matched.length).toBeGreaterThan(0);
    expect(others.length).toBeGreaterThan(0);
    expect(matched.every(([, flag]) => flag === 'true')).toBe(true);
    expect(others.every(([, flag]) => flag === 'false')).toBe(true);
  });
});
