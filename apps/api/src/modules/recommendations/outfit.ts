import type { Category, Slot } from '@wearwise/shared';
import type { CandidateItem } from './retrieval.ts';

export type Outfit = {
  template: 'separates' | 'one_piece';
  /** Top, bottom and footwear, or one-piece and footwear. What two outfits are compared by. */
  core: CandidateItem[];
  layer: CandidateItem | null;
  accessories: CandidateItem[];
};

const TRADITIONAL: Category[] = [
  'kurta',
  'kurti',
  'saree',
  'lehenga_set',
  'salwar_kameez_set',
  'kurta_pajama_set',
  'sherwani_set',
  'anarkali',
];

/** The clothes that make up the look. Accessories only come on top of it. */
export const mainItems = ({ core, layer }: Outfit): CandidateItem[] =>
  layer ? [...core, layer] : core;

export const categoryIn = (outfit: Outfit, slot: Slot): Category | undefined =>
  mainItems(outfit).find(({ attributes }) => attributes.slot === slot)?.attributes.category;

export const isTraditional = ({ core }: Outfit): boolean =>
  core.some(({ attributes }) => TRADITIONAL.includes(attributes.category));
