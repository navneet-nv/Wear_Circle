import type { ItemAttributes, OccasionType } from '@wearcircle/shared';

/** Occasions that people dress the same way for. The AI may have tagged an item with only one. */
const RELATED: Partial<Record<OccasionType, OccasionType[]>> = {
  wedding: ['reception', 'engagement'],
  reception: ['wedding', 'engagement'],
  engagement: ['wedding', 'reception'],
  festival: ['religious_ceremony'],
  religious_ceremony: ['festival'],
  office: ['interview'],
  interview: ['office'],
  // The same plain kurta or saree as for a puja. Strong colours are ruled out separately.
  funeral: ['religious_ceremony'],
  // Hardly anything gets tagged for a date
  date: ['casual_outing'],
};

const FESTIVE: OccasionType[] = ['wedding', 'reception', 'engagement', 'festival'];

/** Weddings and festivals, where bright colours belong together. */
export const isFestive = (occasionType: OccasionType): boolean => FESTIVE.includes(occasionType);

export function isTaggedFor(
  { occasions }: Pick<ItemAttributes, 'occasions'>,
  occasionType: OccasionType,
): boolean {
  const wanted = [occasionType, ...(RELATED[occasionType] ?? [])];
  return occasions.some((occasion) => wanted.includes(occasion));
}
