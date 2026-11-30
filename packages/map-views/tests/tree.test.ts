import { describe, expect, test } from 'bun:test';
import { buildSpaceGraph } from 'structured-context/api';
import { buildTree, type TreeOccurrence, treeConnectors } from '../src/core/layouts/tree/projection';
import { makeHierarchy, makeLevel, makeParentRef, makeSpaceNode } from './builders';
import { fixtureGraph } from './fixture-graph';
import sample from './fixtures/launch-playbook.json';

function occurrences(roots: TreeOccurrence[]): TreeOccurrence[] {
  return roots.flatMap((o) => [o, ...occurrences(o.children)]);
}

describe('sample tree', () => {
  const graph = fixtureGraph(sample);
  const tree = buildTree(graph, 'main');
  const all = occurrences([...tree.roots, ...tree.orphans]);

  test('roots are the Phases, in graph order', () => {
    expect(tree.roots.map((o) => o.node.id)).toEqual(graph.hierarchyRoots.map((n) => n.id));
    expect(tree.roots.every((o) => o.node.resolvedType === 'Phases')).toBe(true);
  });

  test('occurrence keys are unique even though nodes repeat', () => {
    expect(new Set(all.map((o) => o.key)).size).toBe(all.length);
    expect(all.length).toBeGreaterThan(new Set(all.map((o) => o.node.title)).size);
  });

  test('a node with several parents is rendered in full once and repeated elsewhere', () => {
    const webPresence = all.filter((o) => o.node.title === 'Project Website');
    const [primary, ...repeats] = webPresence;
    expect(webPresence.length).toBeGreaterThan(1);
    expect(primary!.repeatOf).toBeUndefined();
    expect(repeats.every((o) => o.repeatOf === primary!.key && o.children.length === 0)).toBe(true);
    expect(tree.primary.get('Project Website.md')).toBe(primary!.key);
  });

  test('only hierarchy edges shape the tree', () => {
    expect(all.some((o) => o.node.resolvedType === 'Outcomes')).toBe(false);
  });

  test('every connector carries the field the parent declares the child through', () => {
    const connectors = treeConnectors(tree);
    expect(connectors.every((connector) => typeof connector.field === 'string' && connector.field.length > 0)).toBe(
      true,
    );
  });

  test('connectors pair each rendered child with its parent occurrence', () => {
    const connectors = treeConnectors(tree);
    expect(connectors.length).toBe(all.length - tree.roots.length - tree.orphans.length);
    expect(tree.crossConnectors).toEqual([]);
  });

  test('cross-edge mode replaces repeats with cross-edge connectors to the primary occurrence', () => {
    const cross = buildTree(graph, 'main', 'cross-edge');
    const crossAll = occurrences([...cross.roots, ...cross.orphans]);
    const repeats = all.filter((o) => o.repeatOf !== undefined);
    expect(crossAll.some((o) => o.repeatOf !== undefined)).toBe(false);
    expect(crossAll.length).toBe(all.length - repeats.length);
    expect(cross.crossConnectors.length).toBe(repeats.length);
    const keys = new Set(crossAll.map((o) => o.key));
    expect(cross.crossConnectors.every((l) => keys.has(l.from) && keys.has(l.to) && l.dashed)).toBe(true);
    expect(cross.crossConnectors.map((l) => l.to)).toContain(cross.primary.get('Project Website.md')!);
  });
});

describe('edge cases', () => {
  const hierarchy = makeHierarchy([makeLevel('goal'), makeLevel('opportunity')]);
  const graph = (nodes: Parameters<typeof buildSpaceGraph>[0]) => buildSpaceGraph(nodes, hierarchy);

  test('hierarchy-typed nodes without a parent become orphans', () => {
    const tree = buildTree(graph([makeSpaceNode('G', 'goal'), makeSpaceNode('O', 'opportunity')]), 'r');
    expect(tree.roots.map((o) => o.node.title)).toEqual(['G']);
    expect(tree.orphans.map((o) => o.node.title)).toEqual(['O']);
  });

  test('a cycle terminates as a repeat', () => {
    const edge = (title: string) =>
      makeParentRef(title, { kind: 'hierarchy', hierarchy: hierarchy.name, selfRef: true });
    const nodes = [
      makeSpaceNode('G', 'goal'),
      makeSpaceNode('A', 'opportunity', {}, undefined, [edge('G'), edge('B')]),
      makeSpaceNode('B', 'opportunity', {}, undefined, [edge('A')]),
    ];
    const tree = buildTree(graph(nodes), 'r');
    const titles = occurrences(tree.roots).map((o) => `${o.node.title}${o.repeatOf ? '*' : ''}`);
    expect(titles).toEqual(['G', 'A', 'B', 'A*']);
  });

  test('a cycle unreachable from any root is still rendered', () => {
    const edge = (title: string) =>
      makeParentRef(title, { kind: 'hierarchy', hierarchy: hierarchy.name, selfRef: true });
    const nodes = [
      makeSpaceNode('A', 'opportunity', {}, undefined, [edge('B')]),
      makeSpaceNode('B', 'opportunity', {}, undefined, [edge('A')]),
    ];
    const tree = buildTree(graph(nodes), 'r');
    expect(occurrences(tree.orphans).map((o) => `${o.node.title}${o.repeatOf ? '*' : ''}`)).toEqual(['A', 'B', 'A*']);
  });

  test('a child referencing the same parent twice occurs once', () => {
    const ref = (field: string) => makeParentRef('G', { kind: 'hierarchy', hierarchy: hierarchy.name, field });
    const nodes = [
      makeSpaceNode('G', 'goal'),
      makeSpaceNode('O', 'opportunity', {}, undefined, [ref('parent'), ref('also')]),
    ];
    const tree = buildTree(graph(nodes), 'r');
    expect(tree.roots[0]!.children.map((o) => o.node.title)).toEqual(['O']);
  });

  test('roots, orphans, and children follow SpaceGraph numeric order', () => {
    const ref = (parent: string) => makeParentRef(parent, { kind: 'hierarchy', hierarchy: hierarchy.name });
    const nodes = [
      makeSpaceNode('G-unordered', 'goal'),
      makeSpaceNode('G-second', 'goal', { order: 2 }),
      makeSpaceNode('G-first', 'goal', { order: 1 }),
      makeSpaceNode('C-late', 'opportunity', { order: 20 }, undefined, [ref('G-first')]),
      makeSpaceNode('C-early', 'opportunity', { order: 5 }, undefined, [ref('G-first')]),
      makeSpaceNode('O-late', 'opportunity', { order: 2 }),
      makeSpaceNode('O-early', 'opportunity', { order: 1 }),
    ];
    const tree = buildTree(graph(nodes), 'r');
    expect(tree.roots.map((o) => o.node.title)).toEqual(['G-first', 'G-second', 'G-unordered']);
    expect(tree.roots[0]!.children.map((o) => o.node.title)).toEqual(['C-early', 'C-late']);
    expect(tree.orphans.map((o) => o.node.title)).toEqual(['O-early', 'O-late']);
  });
});
