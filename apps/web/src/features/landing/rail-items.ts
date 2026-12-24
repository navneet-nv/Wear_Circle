import type { GarmentName } from '@/garments/garment-shapes';

export type RailItem = {
  garment: GarmentName;
  color: string;
  trim?: string;
  name: string;
  worn: string;
};

export const RAIL_ITEMS: RailItem[] = [
  {
    garment: 'kurta',
    color: '#d6186c',
    trim: '#ffd35c',
    name: 'Pink cotton kurta',
    worn: 'Worn 3 times',
  },
  { garment: 'blazer', color: '#24335f', trim: '#141d3a', name: 'Navy blazer', worn: 'Worn once' },
  {
    garment: 'anarkali',
    color: '#12805a',
    trim: '#f2c14e',
    name: 'Green anarkali',
    worn: 'Never worn',
  },
  {
    garment: 'jeans',
    color: '#3c5f9e',
    trim: '#f08a3c',
    name: 'Blue jeans',
    worn: 'Worn 41 times',
  },
  {
    garment: 'shirt',
    color: '#f4c9d6',
    trim: '#ffffff',
    name: 'Pale pink shirt',
    worn: 'Worn 6 times',
  },
  {
    garment: 'nehru',
    color: '#7c1030',
    trim: '#eab84f',
    name: 'Wine Nehru jacket',
    worn: 'Worn twice',
  },
  { garment: 'tee', color: '#c9dc57', trim: '#14693f', name: 'Lime tee', worn: 'Worn 18 times' },
  {
    garment: 'dupatta',
    color: '#f29a1f',
    trim: '#c2185b',
    name: 'Marigold dupatta',
    worn: 'Worn 4 times',
  },
  {
    garment: 'kurta',
    color: '#f9efdd',
    trim: '#d9a93f',
    name: 'Ivory silk kurta',
    worn: 'Never worn',
  },
  {
    garment: 'trousers',
    color: '#3b3f4a',
    trim: '#2a2d36',
    name: 'Charcoal trousers',
    worn: 'Worn 9 times',
  },
  {
    garment: 'anarkali',
    color: '#5b2a86',
    trim: '#ffd35c',
    name: 'Purple anarkali',
    worn: 'Worn once',
  },
  {
    garment: 'shirt',
    color: '#2f6f8f',
    trim: '#e8eef6',
    name: 'Teal shirt',
    worn: 'Worn 12 times',
  },
];
