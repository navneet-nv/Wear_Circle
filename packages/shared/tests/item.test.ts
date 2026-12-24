import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  ItemAnalysisSchema,
  ItemAttributesSchema,
  ListItemsQuerySchema,
  UpdateItemSchema,
} from '../src/index.ts';

const kurta = {
  name: 'Navy embroidered kurta',
  slot: 'top',
  category: 'kurta',
  colors: [{ name: 'navy', hex: '#1A2B4C', share: 1 }],
  pattern: 'embroidered',
  formality: 4,
  warmth: 2,
  seasons: ['all'],
  occasions: ['wedding', 'festival'],
  styleTags: ['traditional'],
  description: 'A navy kurta with embroidery on the collar.',
};

const accepts = (schema: z.ZodType, value: unknown) => schema.safeParse(value).success;

describe('ItemAttributesSchema', () => {
  it('accepts a complete item without the optional fields', () => {
    expect(accepts(ItemAttributesSchema, kurta)).toBe(true);
  });

  it('rejects a category from another slot and points at the field', () => {
    const result = ItemAttributesSchema.safeParse({ ...kurta, category: 'sneakers' });
    expect(result.error?.issues).toEqual([expect.objectContaining({ path: ['category'] })]);
  });

  it('sorts colours by share and normalises the hex code', () => {
    const colors = [
      { name: 'gold', hex: '#D4AF37', share: 0.2 },
      { name: 'navy', hex: '#1A2B4C', share: 0.8 },
    ];
    expect(ItemAttributesSchema.parse({ ...kurta, colors }).colors).toEqual([
      { name: 'navy', hex: '#1a2b4c', share: 0.8 },
      { name: 'gold', hex: '#d4af37', share: 0.2 },
    ]);
  });

  it.each([
    ['an unknown field', { price: 5 }],
    ['formality outside 1 to 5', { formality: 6 }],
    ['formality between two steps', { formality: 2.5 }],
    ['a bad hex code', { colors: [{ name: 'red', hex: 'red', share: 1 }] }],
    ['no colours', { colors: [] }],
    ['no seasons', { seasons: [] }],
    ['an unknown occasion', { occasions: ['picnic'] }],
  ])('rejects %s', (_label, change) => {
    expect(accepts(ItemAttributesSchema, { ...kurta, ...change })).toBe(false);
  });
});

describe('UpdateItemSchema', () => {
  it.each([
    ['one attribute', { attributes: { name: 'Blue kurta' } }],
    ['slot and category together', { attributes: { slot: 'footwear', category: 'juttis' } }],
    ['clearing an optional attribute', { attributes: { material: null } }],
    ['purchase info', { purchase: { date: '2026-12-01', priceInr: 1499, store: null } }],
    ['archiving', { archived: true }],
  ])('accepts %s', (_label, body) => {
    expect(accepts(UpdateItemSchema, body)).toBe(true);
  });

  it.each([
    ['an empty body', {}],
    ['empty attributes', { attributes: {} }],
    ['empty purchase info', { purchase: {} }],
    ['slot without category', { attributes: { slot: 'top' } }],
    ['category without slot', { attributes: { category: 'shirt' } }],
    ['a category from another slot', { attributes: { slot: 'top', category: 'jeans' } }],
    ['clearing a required attribute', { attributes: { name: null } }],
    ['an impossible date', { purchase: { date: '2026-02-30' } }],
    ['a negative price', { purchase: { priceInr: -1 } }],
    ['fields the server controls', { userId: 'x', status: 'ready' }],
  ])('rejects %s', (_label, body) => {
    expect(accepts(UpdateItemSchema, body)).toBe(false);
  });
});

describe('ListItemsQuerySchema', () => {
  it('defaults to 24 items and reads numbers from the query string', () => {
    expect(ListItemsQuerySchema.parse({})).toEqual({ limit: 24 });
    expect(ListItemsQuerySchema.parse({ limit: '60' }).limit).toBe(60);
  });

  it.each([{ limit: '0' }, { limit: '61' }, { slot: 'hat' }, { sort: 'name' }])(
    'rejects %o',
    (query) => {
      expect(accepts(ListItemsQuerySchema, query)).toBe(false);
    },
  );
});

describe('ItemAnalysisSchema', () => {
  it('needs attributes only for clothing', () => {
    const base = { confidence: 0.9, attributes: null };
    expect(accepts(ItemAnalysisSchema, { ...base, isClothing: false })).toBe(true);
    expect(accepts(ItemAnalysisSchema, { ...base, isClothing: true })).toBe(false);
    expect(accepts(ItemAnalysisSchema, { ...base, isClothing: true, attributes: kurta })).toBe(
      true,
    );
  });

  it('rejects a confidence above 1', () => {
    const analysis = { isClothing: true, confidence: 90, attributes: kurta };
    expect(accepts(ItemAnalysisSchema, analysis)).toBe(false);
  });

  it('converts to JSON Schema, which the AI provider needs', () => {
    expect(z.toJSONSchema(ItemAnalysisSchema)).toMatchObject({
      type: 'object',
      required: ['isClothing', 'confidence', 'attributes'],
    });
  });
});
