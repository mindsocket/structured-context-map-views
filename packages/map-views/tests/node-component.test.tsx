import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SpaceNode } from 'structured-context/api';
import { MapView } from '../src/components/MapView';
import { loadMapViewDefinitions } from '../src/node';
import { fixtureGraph } from './fixture-graph';
import sample from './fixtures/launch-playbook.json';

const graph = fixtureGraph(sample);
const [definition] = loadMapViewDefinitions({ spaces: [] }, { configDir: '/nonexistent' });

describe('node components', () => {
  test('every card carries the id of a node in the graph, repeats included', () => {
    const html = renderToStaticMarkup(createElement(MapView, { definition: definition!, graph, values: {} }));
    const ids = [...html.matchAll(/data-node-id="([^"]*)"/g)].map((m) => m[1]!.replaceAll('&amp;', '&'));
    expect(ids.length).toBe([...html.matchAll(/role="button"/g)].length);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(graph.nodes.has(id as SpaceNode['id'])).toBe(true);
  });

  test('marks highlighted and dimmed cards when highlighted is passed', () => {
    const firstId = graph.nodes.keys().next().value as SpaceNode['id'];
    const html = renderToStaticMarkup(
      createElement(MapView, { definition: definition!, graph, values: {}, highlighted: new Set([firstId]) }),
    );
    expect(html).toContain('data-highlighted="true"');
    expect(html).toContain('data-highlighted="false"');
  });
});
