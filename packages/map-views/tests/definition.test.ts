import { describe, expect, test } from 'bun:test';
import { VALIDATION_ISSUE_KINDS } from 'structured-context/types';
import {
  mapViewsForSchema,
  parseMapViewDefinition,
  resolveFilterViewSelection,
  resolveParameterValues,
  resolveRegions,
  selectionFilter,
} from '../src/core/definition';
import { SCHEMA_URL } from '../src/core/schema/schema-url';

const minimal = `{ $id: 'sctx-map-view://t', schema: 'sctx://x', regions: [{ id: 'main', layout: { type: 'tree' } }] }`;

const withParameters = `{
  $id: 'sctx-map-view://t',
  schema: 'sctx://x',
  parameters: {
    orientation: { $ref: 'settings.json#/$defs/orientation', default: 'horizontal' },
    dag: { $ref: 'layouts/tree.json#/$defs/dag', default: 'repeat', title: 'Repeats' },
    fields: { type: 'array', items: { enum: ['status', 'priority'] }, default: ['status'] },
    edges: { type: 'boolean', default: true },
  },
  regions: [{
    id: 'main',
    layout: { type: 'tree', orientation: { $param: 'orientation' }, dag: { $param: 'dag' } },
    nodes: { fields: { $param: 'fields' } },
    edges: { show: { $param: 'edges' } },
  }],
}`;

describe('parseMapViewDefinition', () => {
  test('fills in defaults when resolved', () => {
    const def = parseMapViewDefinition('t', minimal);
    expect(def.id).toBe('sctx-map-view://t');
    expect(def.title).toBe('t');
    expect(resolveRegions(def)).toEqual([
      {
        id: 'main',
        layout: { type: 'tree', orientation: 'vertical', dag: 'repeat' },
        nodes: {
          style: 'card',
          fields: [],
          validation: 'off',
          validationSources: [...VALIDATION_ISSUE_KINDS],
        },
        edges: { show: true, labels: false },
      },
    ]);
  });

  test('derives controls from parameter schemas, including through $ref', () => {
    const def = parseMapViewDefinition('t', withParameters);
    expect(def.parameters.map((p) => [p.name, p.title, p.control])).toEqual([
      ['orientation', 'Orientation', { kind: 'select', options: ['vertical', 'horizontal'] }],
      ['dag', 'Repeats', { kind: 'select', options: ['repeat', 'cross-edge'] }],
      ['fields', 'fields', { kind: 'multiselect', options: ['status', 'priority'] }],
      ['edges', 'edges', { kind: 'toggle' }],
    ]);
  });

  test('resolves parameter $refs written as absolute URLs', () => {
    const def = parseMapViewDefinition(
      't',
      `{ $id: 'sctx-map-view://t', schema: 'x', parameters: { o: { $ref: '${SCHEMA_URL}/settings.json#/$defs/orientation', default: 'vertical' } },
         regions: [{ id: 'a', layout: { type: 'tree', orientation: { $param: 'o' } } }] }`,
    );
    expect(def.parameters[0]!.control).toEqual({ kind: 'select', options: ['vertical', 'horizontal'] });
  });

  test('narrows a referenced setting with allOf', () => {
    const def = parseMapViewDefinition(
      't',
      `{ $id: 'sctx-map-view://t', schema: 'x', parameters: { o: { allOf: [{ $ref: 'settings.json#/$defs/orientation' }, { enum: ['horizontal'] }], default: 'horizontal' } },
         regions: [{ id: 'a', layout: { type: 'tree', orientation: { $param: 'o' } } }] }`,
    );
    expect(def.parameters[0]!.control).toEqual({ kind: 'select', options: ['horizontal'] });
  });

  test('narrows referenced array items with allOf', () => {
    const def = parseMapViewDefinition(
      't',
      `{ $id: 'sctx-map-view://t', schema: 'x', parameters: { f: { $ref: 'settings.json#/$defs/fieldList', allOf: [{ items: { enum: ['a', 'b'] } }], default: ['a'] } },
         regions: [{ id: 'a', layout: { type: 'tree' }, nodes: { fields: { $param: 'f' } } }] }`,
    );
    expect(def.parameters[0]!.control).toEqual({ kind: 'multiselect', options: ['a', 'b'] });
  });

  test('error messages leave out the parameter-binding alternative for plain values', () => {
    expect(() =>
      parseMapViewDefinition(
        't',
        `{ $id: 'sctx-map-view://t', schema: 'x', regions: [{ id: 'a', layout: { type: 'tree' }, nodes: { style: 'bogus' } }] }`,
      ),
    ).toThrow(
      /^Map view "t": \/regions\/0\/nodes\/style must be equal to one of the allowed values \("card", "shape"\)$/,
    );
  });

  test('applies parameter values, falling back to defaults for unknown values', () => {
    const def = parseMapViewDefinition('t', withParameters);
    expect(resolveParameterValues(def)).toEqual({
      orientation: 'horizontal',
      dag: 'repeat',
      fields: ['status'],
      edges: true,
    });
    const [region] = resolveRegions(def, { orientation: 'vertical', dag: 'bogus', edges: false });
    expect(region!.layout).toEqual({ type: 'tree', orientation: 'vertical', dag: 'repeat' });
    expect(region!.nodes.fields).toEqual(['status']);
    expect(region!.edges.show).toBe(false);
  });

  test.each([
    ['{', /invalid JSON5/],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', regions: [{ id: 'a', layout: { type: 'grid' } }] }`,
      /layout has unknown type "grid"/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', regions: [{ id: 'a', layout: { type: 'landscape', strips: [{ group: [{ type: 'A' }] }, { group: [{ type: 'B' }, { field: 's' }] }] } }] }`,
      /the last grouping level of a strip must be a node type/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', parameters: { g: { enum: ['A', 'B'], default: 'A' } }, regions: [{ id: 'a', layout: { type: 'tree', orientation: { $param: 'g' } } }] }`,
      /value "A" isn't valid where it's used/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', regions: [{ id: 'a', layout: { type: 'tree', colour: 'red' } }] }`,
      /must NOT have additional properties \("colour"\)/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', regions: [{ id: 'a', layout: { type: 'tree' } }, { id: 'a', layout: { type: 'tree' } }] }`,
      /duplicate region id/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', regions: [{ id: 'a', layout: { type: 'tree', orientation: { $param: 'o' } } }] }`,
      /"o" is not a declared parameter/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', parameters: { o: { enum: ['up'], default: 'down' } }, regions: [{ id: 'a', layout: { type: 'tree' } }] }`,
      /default "down" doesn't match/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', parameters: { o: { type: 'string', default: 'a' } }, regions: [{ id: 'a', layout: { type: 'tree' } }] }`,
      /no control can be generated/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', parameters: { o: { enum: ['vertical', 'diagonal'], default: 'vertical' } }, regions: [{ id: 'a', layout: { type: 'tree', orientation: { $param: 'o' } } }] }`,
      /value "diagonal" isn't valid where it's used/,
    ],
    [
      `{ $id: 'sctx-map-view://t', schema: 'x', regions: [{ id: 'a', layout: { type: 'xy', x: { field: 'e', domain: [1, 0] }, y: { field: 'v' } } }] }`,
      /x domain must be \[min, max\] with min < max/,
    ],
  ])('rejects %s', (source, message) => {
    expect(() => parseMapViewDefinition('t', source)).toThrow(message);
  });

  test("exposes the first region's filter for hosts to apply", () => {
    expect(selectionFilter(parseMapViewDefinition('t', minimal))).toBeUndefined();
    const filtered = parseMapViewDefinition(
      't',
      `{ $id: 'sctx-map-view://t', schema: 'x', regions: [{ id: 'a', select: { filter: 'my-view' }, layout: { type: 'tree' } }] }`,
    );
    expect(selectionFilter(filtered)).toBe('my-view');
  });

  test('parsed definitions survive a JSON round trip', () => {
    const def = parseMapViewDefinition('t', withParameters);
    expect(JSON.parse(JSON.stringify(def))).toEqual(def);
  });
});

describe('mapViewsForSchema', () => {
  const def = (id: string, schema?: string) =>
    parseMapViewDefinition(
      id,
      `{ $id: 'sctx-map-view://${id}', ${schema ? `schema: '${schema}', ` : ''}regions: [{ id: 'a', layout: { type: 'tree' } }] }`,
    );
  const definitions = [def('a', 'x'), def('b', 'y'), def('any')];

  test('includes definitions without a schema, for every schema', () => {
    expect(mapViewsForSchema(definitions, 'x').map((d) => d.title)).toEqual(['a', 'any']);
    expect(mapViewsForSchema(definitions, undefined).map((d) => d.title)).toEqual(['any']);
  });
});

describe('resolveFilterViewSelection', () => {
  const def = parseMapViewDefinition(
    't',
    `{ $id: 'sctx-map-view://t', filterView: { name: 'by-goal', mode: 'highlight' }, regions: [{ id: 'a', layout: { type: 'tree' } }] }`,
  );

  test('resolves defaults, explicit None, missing views, loading state, and mode overrides', () => {
    expect(resolveFilterViewSelection(def, ['by-goal', 'other'])).toEqual({
      requested: 'by-goal',
      active: 'by-goal',
      missing: undefined,
      mode: 'highlight',
    });
    expect(resolveFilterViewSelection(def, ['by-goal'], { view: null })).toEqual({
      requested: undefined,
      active: undefined,
      missing: undefined,
      mode: 'highlight',
    });
    expect(resolveFilterViewSelection(def, ['other'])).toEqual({
      requested: 'by-goal',
      active: undefined,
      missing: 'by-goal',
      mode: 'highlight',
    });
    expect(resolveFilterViewSelection(def, undefined)).toEqual({
      requested: 'by-goal',
      active: undefined,
      missing: undefined,
      mode: 'highlight',
    });
    expect(resolveFilterViewSelection(def, ['by-goal'], { mode: 'filter' }).mode).toBe('filter');
  });
});
