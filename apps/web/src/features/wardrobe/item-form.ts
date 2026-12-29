import {
  OCCASION_TYPES,
  SEASONS,
  UpdateItemSchema,
  type Category,
  type Color,
  type Fit,
  type Item,
  type ItemAttributes,
  type OccasionType,
  type Pattern,
  type Season,
  type Slot,
  type UpdateItem,
} from '@wearcircle/shared';
import { z } from 'zod';

/** The item as form fields hold it: text for numbers, and an empty text for "not filled in". */
export type ItemFormValues = {
  attributes: {
    name: string;
    slot: Slot;
    category: Category | '';
    subcategory: string;
    colors: Color[];
    pattern: Pattern;
    material: string;
    fit: Fit | '';
    formality: string;
    warmth: string;
    seasons: Season[];
    occasions: OccasionType[];
    /** Separated by commas. */
    styleTags: string;
    description: string;
  };
  purchase: { date: string; priceInr: string; store: string };
};

type Fields = Record<string, unknown>;

export function toFormValues(
  attributes: ItemAttributes,
  purchase: Item['purchase'],
): ItemFormValues {
  return {
    attributes: {
      name: attributes.name,
      slot: attributes.slot,
      category: attributes.category,
      subcategory: attributes.subcategory ?? '',
      colors: attributes.colors,
      pattern: attributes.pattern,
      material: attributes.material ?? '',
      fit: attributes.fit ?? '',
      formality: String(attributes.formality),
      warmth: String(attributes.warmth),
      // In the order of the checkboxes, so ticking one and unticking it again is not a change
      seasons: SEASONS.filter((season) => attributes.seasons.includes(season)),
      occasions: OCCASION_TYPES.filter((occasion) => attributes.occasions.includes(occasion)),
      styleTags: attributes.styleTags.join(', '),
      description: attributes.description,
    },
    purchase: {
      date: purchase?.date ?? '',
      priceInr: purchase?.priceInr === undefined ? '' : String(purchase.priceInr),
      store: purchase?.store ?? '',
    },
  };
}

function toBody({ attributes, purchase }: ItemFormValues): {
  attributes: Fields;
  purchase: Fields;
} {
  // In the API, null is what clears an optional field
  const orNull = (text: string) => text.trim() || null;
  const price = orNull(purchase.priceInr);
  return {
    attributes: {
      ...attributes,
      subcategory: orNull(attributes.subcategory),
      material: orNull(attributes.material),
      fit: orNull(attributes.fit),
      formality: Number(attributes.formality),
      warmth: Number(attributes.warmth),
      styleTags: attributes.styleTags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    },
    purchase: {
      date: orNull(purchase.date),
      // People write prices as "1,499"
      priceInr: price && Number(price.replaceAll(',', '')),
      store: orNull(purchase.store),
    },
  };
}

/** Checks the form with the same rules as the API. */
export const ItemFormSchema = z
  .custom<ItemFormValues>()
  .transform((values): unknown => toBody(values))
  .pipe(UpdateItemSchema);

/** Zod's own messages are written for developers. */
export function describeIssue(issue: z.core.$ZodRawIssue): string | undefined {
  if (issue.code === 'invalid_value') return 'Please choose one.';
  if (issue.code === 'invalid_type' && issue.expected === 'number') {
    return 'Please enter a number, such as 1499.';
  }
  if (issue.code === 'too_small') {
    if (issue.origin === 'string') return 'Please fill this in.';
    if (issue.origin === 'array') return 'Please choose at least one.';
    return `Please use ${issue.minimum} or more.`;
  }
  if (issue.code === 'too_big') {
    if (issue.origin === 'string') return `Please use at most ${issue.maximum} characters.`;
    if (issue.origin === 'array') return `Please use at most ${issue.maximum}.`;
    return `Please use ${issue.maximum.toLocaleString('en-IN')} or less.`;
  }
  return undefined;
}

function pickChanged(before: Fields, after: Fields): Fields {
  const isChanged = ([key, value]: [string, unknown]) =>
    JSON.stringify(value) !== JSON.stringify(before[key]);
  return Object.fromEntries(Object.entries(after).filter(isChanged));
}

/**
 * Only what the user changed, or null. Sending everything would count purchase info as an edit of
 * the AI's work, and would undo what was changed on another device in the meantime.
 */
export function toPatch(before: ItemFormValues, checked: UpdateItem): UpdateItem | null {
  const old = toBody(before);
  const attributes = pickChanged(old.attributes, checked.attributes ?? {});
  const purchase = pickChanged(old.purchase, checked.purchase ?? {});
  if ('slot' in attributes || 'category' in attributes) {
    // The API only accepts these two together
    attributes['slot'] = checked.attributes?.slot;
    attributes['category'] = checked.attributes?.category;
  }
  const patch = UpdateItemSchema.safeParse({
    ...(Object.keys(attributes).length > 0 && { attributes }),
    ...(Object.keys(purchase).length > 0 && { purchase }),
  });
  return patch.success ? patch.data : null;
}

/** What the item will look like once the API has saved the change. */
export function applyPatch(item: Item, { attributes, purchase, archived }: UpdateItem): Item {
  const merge = <T extends object>(current: T, changes: object = {}): T => {
    const merged = Object.entries({ ...current, ...changes }).filter(([, value]) => value !== null);
    return Object.fromEntries(merged) as T;
  };
  return {
    ...item,
    ...(item.attributes && { attributes: merge(item.attributes, attributes) }),
    ...(attributes && { attributesSource: 'user_edited' }),
    ...(purchase && { purchase: merge(item.purchase ?? {}, purchase) }),
    ...(archived !== undefined && { status: archived ? 'archived' : 'ready' }),
  };
}
