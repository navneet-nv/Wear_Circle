import type { GarmentName } from '@/garments/garment-shapes';

export type StoryOutfit = {
  title: string;
  reason: string;
  pieces: { garment: GarmentName; color: string; trim?: string }[];
};

/** Example answers to "Cousin's wedding, evening, outdoor". The first uses the snapped anarkali. */
export const STORY_OUTFITS: StoryOutfit[] = [
  {
    title: 'Green anarkali, marigold dupatta, gold juttis',
    reason: 'You have never worn this anarkali. An evening wedding is its moment.',
    pieces: [
      { garment: 'anarkali', color: '#12805a', trim: '#f2c14e' },
      { garment: 'dupatta', color: '#f29a1f', trim: '#c2185b' },
      { garment: 'juttis', color: '#b98a1e', trim: '#12805a' },
    ],
  },
  {
    title: 'Ivory kurta, wine Nehru jacket, brown juttis',
    reason: 'Dressed up without a sherwani, and the jacket helps when it gets cold outside.',
    pieces: [
      { garment: 'kurta', color: '#f9efdd', trim: '#d9a93f' },
      { garment: 'nehru', color: '#7c1030', trim: '#eab84f' },
      { garment: 'juttis', color: '#7b4a21', trim: '#eab84f' },
    ],
  },
  {
    title: 'Navy blazer, white shirt, charcoal trousers, oxfords',
    reason: 'The safe choice if the family is coming in suits.',
    pieces: [
      { garment: 'blazer', color: '#24335f', trim: '#141d3a' },
      { garment: 'trousers', color: '#3b3f4a', trim: '#2a2d36' },
      { garment: 'oxfords', color: '#6b3a22', trim: '#c08a5e' },
    ],
  },
];
