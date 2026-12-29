import type { ItemFailureReason, Slot } from '@wearcircle/shared';

export const SLOT_LABELS: Record<Slot, { one: string; many: string }> = {
  top: { one: 'Top', many: 'Tops' },
  bottom: { one: 'Bottom', many: 'Bottoms' },
  one_piece: { one: 'Dress or set', many: 'Dresses & sets' },
  outerwear: { one: 'Outerwear', many: 'Outerwear' },
  footwear: { one: 'Footwear', many: 'Footwear' },
  accessory: { one: 'Accessory', many: 'Accessories' },
};

export const FAILURE_LABELS: Record<ItemFailureReason, string> = {
  not_clothing: 'This photo doesn’t look like clothing.',
  unreadable_image: 'We couldn’t make out the item. A clearer photo helps.',
  ai_error: 'Something went wrong on our side. Please try again.',
};

export const WARMTH_LABELS = ['Very light', 'Light', 'Medium', 'Warm', 'Heavy winter wear'];

const SPECIAL_WORDS: Record<string, string> = {
  tshirt: 'T-shirt',
  turban_safa: 'Turban or safa',
  all: 'All year',
};

/** Turns a value from the taxonomy into words: `family_gathering` becomes "Family gathering". */
export function toWords(value: string): string {
  const words = SPECIAL_WORDS[value] ?? value.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
