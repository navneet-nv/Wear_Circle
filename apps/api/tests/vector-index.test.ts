import { describe, expect, it } from 'vitest';
import { isUpToDate, itemVectorIndex } from '../src/modules/items/vector-index.ts';

describe('item vector index', () => {
  const { name, type, definition } = itemVectorIndex(768);

  it('indexes the embedding and every field a search filters on', () => {
    expect({ name, type }).toEqual({ name: 'items_embedding', type: 'vectorSearch' });
    expect(definition.fields).toEqual([
      { type: 'vector', path: 'embedding', numDimensions: 768, similarity: 'cosine' },
      { type: 'filter', path: 'userId' },
      { type: 'filter', path: 'status' },
      { type: 'filter', path: 'attributes.slot' },
      { type: 'filter', path: 'attributes.formality' },
      { type: 'filter', path: 'deletedAt' },
    ]);
  });

  it('recognises an index that is already right, whatever Atlas adds to it', () => {
    const fields = definition.fields.map((field) => ({ ...field, quantization: 'none' }));
    const existing = {
      id: '1',
      queryable: true,
      latestDefinition: { fields: fields.toReversed() },
    };
    expect(isUpToDate(existing, 768)).toBe(true);
  });

  it('notices other dimensions and missing filters', () => {
    expect(isUpToDate({ latestDefinition: definition }, 1536)).toBe(false);
    const fewer = { latestDefinition: { fields: definition.fields.slice(0, 5) } };
    expect(isUpToDate(fewer, 768)).toBe(false);
    expect(isUpToDate({}, 768)).toBe(false);
  });
});
