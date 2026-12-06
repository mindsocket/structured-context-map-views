import { VALIDATION_ISSUE_KINDS } from 'structured-context/types';
import { layoutSchemas } from '../layouts/schemas';
import { parameterisable } from './param-ref';
import { SCHEMA_URL } from './schema-url';

// `map` loses the tuple the definition types are derived from, so it is restated.
type Refs<T extends readonly { $id: string }[]> = { readonly [K in keyof T]: { readonly $ref: T[K]['$id'] } };

/**
 * The map view definition format: shared parameters, and the regions a map view is composed of.
 *
 * Written as TypeScript so the definition types derive from it (`FromSchema`); the JSON files
 * for `$schema` references and editors are generated (`bun run generate:schemas`).
 */
export const definitionSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: `${SCHEMA_URL}/definition.json`,
  title: 'Map view definition',
  description:
    'Declares how spaces of one schema are projected into a map view: shared parameters, and the regions the map view is composed of.',
  type: 'object',
  required: ['$id', 'regions'],
  additionalProperties: false,
  properties: {
    $schema: { type: 'string' },
    $id: {
      type: 'string',
      pattern: '^sctx-map-view://[^/]+(/[^/]+)?$',
      description:
        'Identifier, namespaced by where the definition is found: "sctx-map-view://core/<name>" (bundled), "sctx-map-view://<plugin>/<name>" (a plugin) or "sctx-map-view://<name>" (the config folder).',
    },
    title: { type: 'string', minLength: 1, description: 'Display name. Defaults to the last segment of the `$id`.' },
    description: { type: 'string' },
    schema: {
      type: 'string',
      minLength: 1,
      description:
        '`$id` of the structured-context schema whose spaces this map view applies to. Omitted: it applies to every schema.',
    },
    parameters: {
      type: 'object',
      description:
        'Settings the reader can change. Each is a JSON Schema with a default, bound to settings anywhere in the definition with { "$param": "<name>" }.',
      additionalProperties: { $ref: '#/$defs/parameter' },
    },
    filterView: {
      type: 'object',
      description:
        "Named filter view from the schema's `$metadata.views` or the space's config that the reader can parameterise to filter or highlight nodes across the map view.",
      required: ['name'],
      additionalProperties: false,
      properties: {
        name: {
          type: 'string',
          minLength: 1,
          description: "Name of a filter view in the schema's `$metadata.views` or the space's config.",
        },
        mode: {
          type: 'string',
          enum: ['filter', 'highlight'],
          default: 'filter',
          description: 'Initial mode: show only matching nodes, or show all nodes and emphasise matches.',
        },
      },
    },
    regions: {
      type: 'array',
      minItems: 1,
      description:
        'Parts of the map view, each with its own layout, nodes and edges. Only the first region is rendered for now.',
      items: { $ref: '#/$defs/region' },
    },
  },
  $defs: {
    parameter: {
      type: 'object',
      description:
        "A JSON Schema for the parameter's values (it can $ref, narrow or extend the bundled setting definitions), plus a title for its control.",
      required: ['default'],
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        default: {},
      },
    },
    paramRef: {
      type: 'object',
      description: "Takes this setting's value from a declared parameter.",
      required: ['$param'],
      additionalProperties: false,
      properties: { $param: { type: 'string', minLength: 1 } },
    },
    region: {
      type: 'object',
      required: ['id', 'layout'],
      additionalProperties: false,
      properties: {
        id: {
          type: 'string',
          minLength: 1,
          description: 'Unique within the map view; part of every occurrence key in the region.',
        },
        select: {
          type: 'object',
          description: 'Which nodes of the space the region shows. By default, all of them.',
          additionalProperties: false,
          properties: {
            filter: {
              type: 'string',
              minLength: 1,
              description:
                "A structured-context filter: a view name from the space's config, or an expression such as `WHERE …` or `SELECT … WHERE …`.",
            },
          },
        },
        layout: {
          description: 'How the region is arranged, chosen by `type`.',
          type: 'object',
          required: ['type'],
          // Ajv validates only the branch `type` selects, so errors name that layout's settings.
          discriminator: { propertyName: 'type' },
          oneOf: layoutSchemas.map((schema) => ({ $ref: schema.$id })) as unknown as Refs<typeof layoutSchemas>,
        },
        nodes: {
          type: 'object',
          additionalProperties: false,
          default: {},
          properties: {
            style: parameterisable(
              { $ref: `${SCHEMA_URL}/settings.json#/$defs/nodeStyle` },
              'card',
              'How nodes are drawn.',
            ),
            fields: parameterisable(
              { $ref: `${SCHEMA_URL}/settings.json#/$defs/fieldList` },
              [],
              'Schema fields shown on cards.',
            ),
            validation: parameterisable(
              { $ref: `${SCHEMA_URL}/settings.json#/$defs/validationLevel` },
              'off',
              'The lowest severity of validation result shown on nodes, or off. Needs the host to supply results.',
            ),
            validationSources: parameterisable(
              { $ref: `${SCHEMA_URL}/settings.json#/$defs/validationSources` },
              VALIDATION_ISSUE_KINDS,
              'Which kinds of validation result are shown.',
            ),
          },
        },
        edges: {
          type: 'object',
          additionalProperties: false,
          default: {},
          properties: {
            show: parameterisable({ type: 'boolean' }, true, 'Whether connectors are drawn.'),
            labels: parameterisable(
              { type: 'boolean' },
              false,
              'Whether each connector is labelled with the field the relationship is declared in.',
            ),
          },
        },
      },
    },
  },
} as const;
