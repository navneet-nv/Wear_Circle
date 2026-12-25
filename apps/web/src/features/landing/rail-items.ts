import type { GarmentName } from '@/garments/garment-shapes';

export type RailItem = {
  garment: GarmentName;
  color: string;
  trim?: string;
  name: string;
  /** How many times it was worn. */
  worn: number;
};

/** An example wardrobe. */
export const RAIL_ITEMS: RailItem[] = [
  {
    garment: 'kurta',
    color: '#d6186c',
    trim: '#ffd35c',
    name: 'Pink cotton kurta',
    worn: 3,
  },
  { garment: 'blazer', color: '#24335f', trim: '#141d3a', name: 'Navy blazer', worn: 1 },
  {
    garment: 'anarkali',
    color: '#12805a',
    trim: '#f2c14e',
    name: 'Green anarkali',
    worn: 0,
  },
  {
    garment: 'jeans',
    color: '#3c5f9e',
    trim: '#f08a3c',
    name: 'Blue jeans',
    worn: 41,
  },
  {
    garment: 'shirt',
    color: '#f4c9d6',
    trim: '#ffffff',
    name: 'Pale pink shirt',
    worn: 6,
  },
  {
    garment: 'nehru',
    color: '#7c1030',
    trim: '#eab84f',
    name: 'Wine Nehru jacket',
    worn: 2,
  },
  { garment: 'tee', color: '#c9dc57', trim: '#14693f', name: 'Lime tee', worn: 18 },
  {
    garment: 'dupatta',
    color: '#f29a1f',
    trim: '#c2185b',
    name: 'Marigold dupatta',
    worn: 4,
  },
  {
    garment: 'kurta',
    color: '#f9efdd',
    trim: '#d9a93f',
    name: 'Ivory silk kurta',
    worn: 0,
  },
  {
    garment: 'trousers',
    color: '#3b3f4a',
    trim: '#2a2d36',
    name: 'Charcoal trousers',
    worn: 9,
  },
  {
    garment: 'anarkali',
    color: '#5b2a86',
    trim: '#ffd35c',
    name: 'Purple anarkali',
    worn: 1,
  },
  {
    garment: 'shirt',
    color: '#2f6f8f',
    trim: '#e8eef6',
    name: 'Teal shirt',
    worn: 12,
  },
];

const ON_REPEAT = 10;

export const RAIL_VIEWS = [
  { value: 'all', label: 'All', matches: () => true },
  { value: 'repeat', label: 'On repeat', matches: ({ worn }: RailItem) => worn >= ON_REPEAT },
  { value: 'never', label: 'Never worn', matches: ({ worn }: RailItem) => worn === 0 },
] as const;
export type RailView = (typeof RAIL_VIEWS)[number]['value'];

export function wornText(times: number): string {
  if (times === 0) return 'Never worn';
  if (times === 1) return 'Worn once';
  if (times === 2) return 'Worn twice';
  return `Worn ${times} times`;
}
