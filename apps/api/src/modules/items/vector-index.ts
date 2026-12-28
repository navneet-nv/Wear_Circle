import { z } from 'zod';

export const ITEM_VECTOR_INDEX = 'items_embedding';

/**
 * A search can only filter on fields listed here. `deletedAt` is one of them because deleted items
 * keep their embedding for 7 days, and would otherwise take the places of clothes that still exist.
 * The same goes for `attributes.formality`: filtering after the search could leave nothing.
 */
const FILTER_PATHS = ['userId', 'status', 'attributes.slot', 'attributes.formality', 'deletedAt'];

export function itemVectorIndex(dimensions: number) {
  return {
    name: ITEM_VECTOR_INDEX,
    type: 'vectorSearch',
    definition: {
      fields: [
        { type: 'vector', path: 'embedding', numDimensions: dimensions, similarity: 'cosine' },
        ...FILTER_PATHS.map((path) => ({ type: 'filter', path })),
      ],
    },
  };
}

const ExistingIndexSchema = z.object({
  latestDefinition: z.object({
    fields: z.array(
      z.object({
        type: z.string(),
        path: z.string(),
        numDimensions: z.number().optional(),
        similarity: z.string().optional(),
      }),
    ),
  }),
});

/** Whether an index that Atlas lists already is the one we want. Order and extras do not matter. */
export function isUpToDate(existing: unknown, dimensions: number): boolean {
  const parsed = ExistingIndexSchema.safeParse(existing);
  if (!parsed.success) return false;
  const describe = (fields: object[]) => fields.map((field) => JSON.stringify(field)).sort();
  const wanted = itemVectorIndex(dimensions).definition.fields;
  const found = parsed.data.latestDefinition.fields;
  return describe(found).join() === describe(wanted).join();
}
