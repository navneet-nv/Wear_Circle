import { UpdateItemSchema, type Color } from '@wearcircle/shared';
import { describe, expect, it } from 'vitest';
import { addColor, makeMainColor, removeColor } from '../src/features/wardrobe/colors';
import {
  applyPatch,
  describeIssue,
  ItemFormSchema,
  toFormValues,
  toPatch,
  type ItemFormValues,
} from '../src/features/wardrobe/item-form';
import { daysLeft } from '../src/features/wardrobe/recovery';
import { readyItem } from './helpers/items';

const item = {
  ...readyItem({ material: 'cotton', fit: 'regular', occasions: ['festival', 'wedding'] }),
  purchase: { priceInr: 1499, store: 'Fabindia' },
};
if (!item.attributes) throw new Error('the fixture has attributes');
const before = toFormValues(item.attributes, item.purchase);

type Changes = {
  attributes?: Partial<ItemFormValues['attributes']>;
  purchase?: Partial<ItemFormValues['purchase']>;
};
const edited = ({ attributes, purchase }: Changes): ItemFormValues => ({
  attributes: { ...before.attributes, ...attributes },
  purchase: { ...before.purchase, ...purchase },
});
const patchFor = (changes: Changes) => toPatch(before, ItemFormSchema.parse(edited(changes)));

describe('what an edit sends', () => {
  it('is nothing when nothing changed, not even by spaces', () => {
    expect(patchFor({})).toBeNull();
    expect(patchFor({ attributes: { name: ` ${before.attributes.name} ` } })).toBeNull();
  });

  it('is only the fields that changed', () => {
    expect(patchFor({ attributes: { name: 'Diwali kurta', formality: '4' } })).toEqual({
      attributes: { name: 'Diwali kurta', formality: 4 },
    });
    expect(patchFor({ attributes: { styleTags: 'ethnic, festive ,' } })).toEqual({
      attributes: { styleTags: ['ethnic', 'festive'] },
    });
  });

  it('never counts purchase info as an edit of the details', () => {
    expect(patchFor({ purchase: { priceInr: '1,299', date: '2026-11-02' } })).toEqual({
      purchase: { priceInr: 1299, date: '2026-11-02' },
    });
  });

  it('clears optional fields with null, which the API understands', () => {
    const patch = patchFor({ attributes: { material: ' ', fit: '' }, purchase: { store: '' } });
    expect(patch).toEqual({ attributes: { material: null, fit: null }, purchase: { store: null } });
    expect(UpdateItemSchema.safeParse(patch).success).toBe(true);
  });

  it('sends kind and type together, even if only one of them changed', () => {
    expect(patchFor({ attributes: { category: 'shirt' } })).toEqual({
      attributes: { slot: 'top', category: 'shirt' },
    });
  });
});

describe('messages', () => {
  it.each<[string, Changes, string, string]>([
    ['a missing name', { attributes: { name: ' ' } }, 'attributes.name', 'Please fill this in.'],
    ['a long name', { attributes: { name: 'x'.repeat(81) } }, 'attributes.name', 'at most 80'],
    ['no type', { attributes: { category: '' } }, 'attributes.category', 'Please choose one.'],
    ['no season', { attributes: { seasons: [] } }, 'attributes.seasons', 'at least one'],
    ['a price in words', { purchase: { priceInr: 'cheap' } }, 'purchase.priceInr', 'a number'],
    ['a negative price', { purchase: { priceInr: '-5' } }, 'purchase.priceInr', '0 or more'],
    ['a huge price', { purchase: { priceInr: '99999999' } }, 'purchase.priceInr', '1,00,00,000'],
  ])('explains %s', (_case, changes, path, message) => {
    const result = ItemFormSchema.safeParse(edited(changes), { error: describeIssue });
    const issues = result.error?.issues.map((issue) => [issue.path.join('.'), issue.message]);
    expect(issues).toEqual([[path, expect.stringContaining(message)]]);
  });
});

describe('applyPatch', () => {
  it('shows an edit the way the API will save it', () => {
    const after = applyPatch(item, {
      attributes: { name: 'Diwali kurta', material: null },
      purchase: { store: null, date: '2026-11-02' },
    });
    expect(after.attributes).toEqual({
      ...item.attributes,
      name: 'Diwali kurta',
      material: undefined,
    });
    expect(after.attributesSource).toBe('user_edited');
    expect(after.purchase).toEqual({ priceInr: 1499, date: '2026-11-02' });
    expect(after.status).toBe('ready');
  });

  it('archives without touching anything else', () => {
    expect(applyPatch(item, { archived: true })).toEqual({ ...item, status: 'archived' });
  });
});

describe('colours', () => {
  const colors: Color[] = [
    { name: 'navy', hex: '#1f2a55', share: 0.7 },
    { name: 'gold', hex: '#cfa03a', share: 0.3 },
  ];
  const names = (list: Color[]) => list.map(({ name }) => name);
  const total = (list: Color[]) => list.reduce((sum, { share }) => sum + share, 0);

  it.each<[string, Color[], string[]]>([
    ['adding', addColor(colors, { name: 'red', hex: '#cf2230' }), ['navy', 'gold', 'red']],
    ['removing', removeColor(colors, 0), ['gold']],
    ['a new main colour', makeMainColor(colors, 1), ['gold', 'navy']],
  ])('keeps the chosen order when saved after %s', (_case, changed, expected) => {
    expect(names(changed)).toEqual(expected);
    expect(total(changed)).toBeCloseTo(1, 1);
    // The API sorts by share, so the shares have to fall in the same order
    const saved = ItemFormSchema.parse(edited({ attributes: { colors: changed } }));
    expect(names(saved.attributes?.colors ?? [])).toEqual(expected);
  });
});

it.each([
  ['2026-12-28T10:00:00.000Z', 7],
  ['2026-12-25T10:00:00.000Z', 4],
  ['2026-12-21T10:00:01.000Z', 1],
  ['2026-12-20T10:00:00.000Z', 0],
  // The clock of the phone runs behind
  ['2026-12-28T10:05:00.000Z', 7],
])('an item deleted at %s has %i days left', (deletedAt, days) => {
  expect(daysLeft(deletedAt, Date.parse('2026-12-28T10:00:00.000Z'))).toBe(days);
});
