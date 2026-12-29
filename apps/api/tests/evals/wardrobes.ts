import type { Category, Formality, ItemAttributes, OccasionType } from '@wearcircle/shared';
import { CATEGORIES, SLOTS } from '@wearcircle/shared';
import type { SeedItem } from '../helpers/test-items.ts';

const HEX = {
  black: '#1b1a1d',
  white: '#fafafa',
  cream: '#f4ead2',
  grey: '#8f9199',
  navy: '#1f2a55',
  beige: '#dcc7a1',
  brown: '#6b4226',
  tan: '#c69c6d',
  gold: '#cfa03a',
  olive: '#6b6b3a',
  red: '#c4202e',
  maroon: '#6e1428',
  pink: '#ec5a9c',
  'pastel pink': '#f4c6d2',
  yellow: '#f3c11b',
  orange: '#ee7b22',
  green: '#2c8a57',
  teal: '#1f7a7a',
  'light blue': '#a9c9e8',
  blue: '#3b5b8c',
} as const;

const OCCASIONS: Record<string, OccasionType[]> = {
  wedding: ['wedding', 'reception', 'engagement', 'festival'],
  festive: ['festival', 'religious_ceremony', 'family_gathering', 'wedding'],
  puja: ['religious_ceremony', 'family_gathering', 'festival'],
  office: ['office', 'interview'],
  smart: ['party', 'date', 'office', 'family_gathering'],
  party: ['party', 'date'],
  casual: ['casual_outing', 'college', 'travel'],
  sports: ['sports', 'home'],
  home: ['home', 'travel'],
  any: ['office', 'party', 'date', 'casual_outing', 'college', 'wedding', 'family_gathering'],
};

type Row = [
  category: Category,
  name: string,
  color: keyof typeof HEX,
  formality: Formality,
  warmth: ItemAttributes['warmth'],
  occasions: keyof typeof OCCASIONS,
];

function toItem([category, name, color, formality, warmth, occasions]: Row) {
  const slot = SLOTS.find((s) => (CATEGORIES[s] as readonly Category[]).includes(category));
  if (!slot) throw new Error(`no slot has the category ${category}`);
  return {
    slot,
    category,
    name,
    colors: [{ name: color, hex: HEX[color], share: 1 }],
    formality,
    warmth,
    occasions: OCCASIONS[occasions] ?? [],
    description: `${name}.`,
  } satisfies SeedItem;
}

const MENSWEAR: Row[] = [
  ['shirt', 'White formal shirt', 'white', 4, 2, 'office'],
  ['shirt', 'Light blue oxford shirt', 'light blue', 4, 2, 'office'],
  ['shirt', 'Black party shirt', 'black', 3, 2, 'party'],
  ['polo', 'Navy polo', 'navy', 3, 2, 'smart'],
  ['tshirt', 'White cotton T-shirt', 'white', 2, 1, 'casual'],
  ['tshirt', 'Olive T-shirt', 'olive', 2, 1, 'casual'],
  ['hoodie', 'Maroon hoodie', 'maroon', 2, 4, 'casual'],
  ['sweater', 'Grey wool sweater', 'grey', 3, 4, 'casual'],
  ['kurta', 'Maroon silk kurta', 'maroon', 5, 2, 'wedding'],
  ['kurta', 'Navy embroidered kurta', 'navy', 4, 2, 'festive'],
  ['kurta', 'White cotton kurta', 'white', 3, 1, 'puja'],
  ['kurta', 'Yellow cotton kurta', 'yellow', 3, 1, 'festive'],
  ['trousers', 'Black formal trousers', 'black', 4, 2, 'office'],
  ['chinos', 'Beige chinos', 'beige', 3, 2, 'smart'],
  ['jeans', 'Blue jeans', 'blue', 2, 2, 'casual'],
  ['track_pants', 'Grey track pants', 'grey', 1, 2, 'sports'],
  ['shorts', 'Black shorts', 'black', 1, 1, 'sports'],
  ['churidar', 'White churidar', 'white', 4, 1, 'wedding'],
  ['pajama', 'White cotton pajama', 'white', 3, 1, 'puja'],
  ['sherwani_set', 'Cream sherwani set', 'cream', 5, 3, 'wedding'],
  ['blazer', 'Navy blazer', 'navy', 4, 3, 'office'],
  ['nehru_jacket', 'Black Nehru jacket', 'black', 4, 3, 'wedding'],
  ['jacket', 'Black puffer jacket', 'black', 2, 5, 'casual'],
  ['formal_shoes', 'Black oxford shoes', 'black', 5, 2, 'office'],
  ['loafers', 'Brown loafers', 'brown', 3, 2, 'smart'],
  ['sneakers', 'White sneakers', 'white', 2, 2, 'casual'],
  ['sports_shoes', 'Running shoes', 'grey', 1, 2, 'sports'],
  ['mojaris', 'Gold mojaris', 'gold', 5, 1, 'wedding'],
  ['kolhapuris', 'Tan kolhapuris', 'tan', 3, 1, 'festive'],
  ['watch', 'Steel watch', 'grey', 4, 1, 'any'],
];

const WOMENSWEAR: Row[] = [
  ['shirt', 'White office shirt', 'white', 4, 2, 'office'],
  ['blouse', 'Black satin blouse', 'black', 4, 2, 'party'],
  ['crop_top', 'Red crop top', 'red', 3, 1, 'party'],
  ['tshirt', 'Navy T-shirt', 'navy', 2, 1, 'casual'],
  ['kurti', 'Pink printed kurti', 'pink', 3, 1, 'casual'],
  ['kurta', 'White chikankari kurta', 'white', 3, 1, 'puja'],
  ['sweater', 'Beige knit sweater', 'beige', 3, 4, 'casual'],
  ['trousers', 'Black tailored trousers', 'black', 4, 2, 'office'],
  ['jeans', 'Blue jeans', 'blue', 2, 2, 'casual'],
  ['palazzo', 'White palazzo', 'white', 3, 1, 'puja'],
  ['skirt', 'Black skirt', 'black', 3, 1, 'party'],
  ['leggings', 'Black leggings', 'black', 1, 2, 'sports'],
  ['saree', 'Red silk saree', 'red', 5, 2, 'wedding'],
  ['lehenga_set', 'Pastel pink lehenga', 'pastel pink', 5, 2, 'wedding'],
  ['anarkali', 'Green silk anarkali', 'green', 4, 2, 'festive'],
  ['salwar_kameez_set', 'Yellow cotton salwar suit', 'yellow', 3, 1, 'festive'],
  ['saree', 'Cream cotton saree', 'cream', 3, 1, 'puja'],
  ['dress', 'Black evening dress', 'black', 4, 1, 'party'],
  ['dress', 'Teal summer dress', 'teal', 2, 1, 'casual'],
  ['blazer', 'Grey blazer', 'grey', 4, 3, 'office'],
  ['shawl', 'Maroon wool shawl', 'maroon', 4, 4, 'festive'],
  ['denim_jacket', 'Denim jacket', 'blue', 2, 3, 'casual'],
  ['heels', 'Gold heels', 'gold', 5, 1, 'wedding'],
  ['heels', 'Black heels', 'black', 4, 1, 'smart'],
  ['juttis', 'Embroidered juttis', 'gold', 4, 1, 'festive'],
  ['flats', 'Tan flats', 'tan', 3, 1, 'any'],
  ['sneakers', 'White sneakers', 'white', 2, 2, 'casual'],
  ['sports_shoes', 'Running shoes', 'grey', 1, 2, 'sports'],
  ['jewellery', 'Gold jhumkas', 'gold', 4, 1, 'wedding'],
  ['bag', 'Black handbag', 'black', 3, 1, 'any'],
];

/** A student with few things of every kind. */
const SMALL: Row[] = [
  ['shirt', 'Checked shirt', 'light blue', 3, 2, 'smart'],
  ['tshirt', 'Black T-shirt', 'black', 2, 1, 'casual'],
  ['tshirt', 'Yellow T-shirt', 'yellow', 2, 1, 'casual'],
  ['sweatshirt', 'Grey sweatshirt', 'grey', 2, 4, 'casual'],
  ['kurta', 'White kurta', 'white', 3, 1, 'puja'],
  ['kurta', 'Maroon kurta', 'maroon', 4, 2, 'wedding'],
  ['jeans', 'Blue jeans', 'blue', 2, 2, 'casual'],
  ['trousers', 'Grey trousers', 'grey', 4, 2, 'office'],
  ['track_pants', 'Black track pants', 'black', 1, 2, 'sports'],
  ['pajama', 'White pajama', 'white', 3, 1, 'puja'],
  ['kurta_pajama_set', 'Cream kurta set', 'cream', 4, 2, 'wedding'],
  ['dress', 'Navy dress', 'navy', 3, 1, 'smart'],
  ['jacket', 'Navy jacket', 'navy', 3, 4, 'casual'],
  ['shawl', 'Brown shawl', 'brown', 3, 4, 'festive'],
  ['sneakers', 'White sneakers', 'white', 2, 2, 'casual'],
  ['formal_shoes', 'Black formal shoes', 'black', 4, 2, 'office'],
  ['kolhapuris', 'Brown kolhapuris', 'brown', 3, 1, 'festive'],
  ['juttis', 'Cream juttis', 'cream', 4, 1, 'wedding'],
  ['watch', 'Black watch', 'black', 3, 1, 'any'],
  ['cap', 'Red cap', 'red', 1, 1, 'casual'],
];

export const WARDROBES = {
  menswear: MENSWEAR.map(toItem),
  womenswear: WOMENSWEAR.map(toItem),
  small: SMALL.map(toItem),
} as const;
export type WardrobeName = keyof typeof WARDROBES;
