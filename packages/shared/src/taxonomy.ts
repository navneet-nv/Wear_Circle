export const SLOTS = ['top', 'bottom', 'one_piece', 'outerwear', 'footwear', 'accessory'] as const;
export type Slot = (typeof SLOTS)[number];

export const CATEGORIES = {
  top: [
    'tshirt',
    'shirt',
    'polo',
    'blouse',
    'crop_top',
    'tank_top',
    'sweater',
    'sweatshirt',
    'hoodie',
    'kurta',
    'kurti',
    'tunic',
  ],
  bottom: [
    'jeans',
    'trousers',
    'chinos',
    'shorts',
    'skirt',
    'track_pants',
    'joggers',
    'pajama',
    'churidar',
    'dhoti',
    'palazzo',
    'leggings',
    'salwar',
  ],
  one_piece: [
    'dress',
    'jumpsuit',
    'saree',
    'lehenga_set',
    'salwar_kameez_set',
    'kurta_pajama_set',
    'sherwani_set',
    'anarkali',
    'gown',
  ],
  outerwear: [
    'jacket',
    'denim_jacket',
    'leather_jacket',
    'blazer',
    'coat',
    'nehru_jacket',
    'waistcoat',
    'shrug',
    'cardigan',
    'shawl',
  ],
  footwear: [
    'sneakers',
    'formal_shoes',
    'loafers',
    'boots',
    'sandals',
    'heels',
    'flats',
    'juttis',
    'mojaris',
    'kolhapuris',
    'slippers',
    'sports_shoes',
  ],
  accessory: [
    'watch',
    'belt',
    'tie',
    'dupatta',
    'stole',
    'scarf',
    'cap',
    'sunglasses',
    'bag',
    'jewellery',
    'pocket_square',
    'turban_safa',
  ],
} as const satisfies Record<Slot, readonly string[]>;
export type Category = (typeof CATEGORIES)[Slot][number];

export const FORMALITY = {
  1: 'loungewear',
  2: 'casual',
  3: 'smart-casual',
  4: 'semi-formal / festive',
  5: 'formal / wedding',
} as const;
export type Formality = keyof typeof FORMALITY;

export const PATTERNS = [
  'solid',
  'striped',
  'checked',
  'printed',
  'floral',
  'embroidered',
  'graphic',
  'textured',
  'other',
] as const;
export type Pattern = (typeof PATTERNS)[number];

export const SEASONS = ['summer', 'monsoon', 'winter', 'all'] as const;
export type Season = (typeof SEASONS)[number];

export const OCCASION_TYPES = [
  'wedding',
  'reception',
  'engagement',
  'family_gathering',
  'religious_ceremony',
  'festival',
  'party',
  'date',
  'casual_outing',
  'college',
  'office',
  'interview',
  'travel',
  'sports',
  'funeral',
  'home',
  'other',
] as const;
export type OccasionType = (typeof OCCASION_TYPES)[number];

export const WARDROBE_SECTIONS = ['menswear', 'womenswear', 'both'] as const;
export type WardrobeSection = (typeof WARDROBE_SECTIONS)[number];
