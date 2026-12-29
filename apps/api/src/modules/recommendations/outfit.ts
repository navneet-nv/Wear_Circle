import type { Category, OutfitTemplate, Slot } from '@wearwise/shared';
import type { CandidateItem } from './retrieval.ts';

export type Outfit = {
  template: OutfitTemplate;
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

/** Mojaris belong to traditional clothes. Juttis and kolhapuris go with jeans as well. */
export const goesWithAnything = (shoes: Category): boolean => shoes !== 'mojaris';

/** Whether shoes suit the top or one-piece they are worn with. */
export const shoesSuit = (shoes: Category, garment: Category): boolean =>
  goesWithAnything(shoes) || TRADITIONAL.includes(garment);

/** The clothes that make up the look. Accessories only come on top of it. */
export const mainItems = ({ core, layer }: Outfit): CandidateItem[] =>
  layer ? [...core, layer] : core;

export const categoryIn = (outfit: Outfit, slot: Slot): Category | undefined =>
  mainItems(outfit).find(({ attributes }) => attributes.slot === slot)?.attributes.category;

export const isTraditional = ({ core }: Outfit): boolean =>
  core.some(({ attributes }) => TRADITIONAL.includes(attributes.category));

const LAYERS_FOR_TRADITIONAL: Category[] = ['nehru_jacket', 'waistcoat', 'shawl', 'shrug'];

/** Nobody wears a blazer or a puffer over a kurta set. */
export const layerSuits = (layer: Category, outfit: Outfit): boolean =>
  !isTraditional(outfit) || LAYERS_FOR_TRADITIONAL.includes(layer);
