import { ItemAnalysisSchema, ParsedOccasionSchema } from '@wearcircle/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FAKE_ANALYSES } from '../../src/ai/fake-fixtures.ts';
import { toStrictJsonSchema, withoutOptionalNulls } from '../../src/ai/strict-schema.ts';

type Node = Record<string, unknown>;

/** Every object anywhere in the schema. */
function objectsIn(value: unknown): Node[] {
  if (Array.isArray(value)) return value.flatMap(objectsIn);
  if (typeof value !== 'object' || value === null) return [];
  const node = value as Node;
  const inside = Object.values(node).flatMap(objectsIn);
  return node['type'] === 'object' ? [node, ...inside] : inside;
}

describe('toStrictJsonSchema', () => {
  it.each([
    ['item', ItemAnalysisSchema, 3],
    ['occasion', ParsedOccasionSchema, 2],
  ])("follows OpenAI's strict rules everywhere in the %s schema", (_label, source, count) => {
    const schema = toStrictJsonSchema(source);
    const objects = objectsIn(schema);
    expect(objects).toHaveLength(count);
    for (const object of objects) {
      expect(object['additionalProperties']).toBe(false);
      expect(object['required']).toEqual(Object.keys(object['properties'] as Node));
    }
    expect(schema['type']).toBe('object');
    expect(JSON.stringify(schema)).not.toMatch(/"\$schema"|"allOf"|"oneOf"|"not"|"const"/);
  });

  it('lets optional fields be null and turns number scales into ranges', () => {
    const schema = z.strictObject({ a: z.string().optional(), b: z.literal([1, 2, 3]) });
    expect(toStrictJsonSchema(schema)['properties']).toEqual({
      a: { anyOf: [{ type: 'string' }, { type: 'null' }] },
      b: { type: 'integer', minimum: 1, maximum: 3 },
    });
  });
});

describe('withoutOptionalNulls', () => {
  it('removes nulls only where the field may be left out', () => {
    const schema = z.strictObject({
      needed: z.string().nullable(),
      extra: z.string().optional(),
      list: z.array(z.strictObject({ x: z.number().optional() })),
    });
    const answer = { needed: null, extra: null, list: [{ x: null }, { x: 1 }] };
    expect(withoutOptionalNulls(answer, schema)).toEqual({ needed: null, list: [{}, { x: 1 }] });
  });

  it('makes a strict-mode answer valid for our item schema, inside the nullable part too', () => {
    const answer = structuredClone<{ attributes: Node }>(FAKE_ANALYSES.sneakers as never);
    Object.assign(answer.attributes, { subcategory: null, material: null, fit: null });
    expect(ItemAnalysisSchema.safeParse(answer).success).toBe(false);
    const parsed = ItemAnalysisSchema.parse(withoutOptionalNulls(answer, ItemAnalysisSchema));
    expect(parsed.attributes).not.toHaveProperty('material');
  });

  it('keeps "not clothing" answers as they are', () => {
    const answer = { isClothing: false, confidence: 1, attributes: null };
    expect(withoutOptionalNulls(answer, ItemAnalysisSchema)).toEqual(answer);
  });
});
