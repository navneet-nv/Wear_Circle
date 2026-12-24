import type { ClothName } from '@/cloth/cloths';
import type { GarmentName } from '@/garments/garment-shapes';

/** Position and width are percentages of the square stage; `turn` is in degrees. */
export type LaidPiece = {
  garment: GarmentName;
  color: string;
  trim?: string;
  left: number;
  top: number;
  width: number;
  turn: number;
};

export type Occasion = {
  cloth: ClothName;
  label: string;
  outfit: string;
  reason: string;
  pieces: LaidPiece[];
};

export const OCCASIONS: Occasion[] = [
  {
    cloth: 'haldi',
    label: 'Haldi',
    outfit: 'Pink cotton kurta, white churidar, kolhapuris.',
    reason: 'Pink pops on yellow, and the churidar is old enough to ruin.',
    pieces: [
      {
        garment: 'churidar',
        color: '#fdf8ee',
        trim: '#d8c49f',
        left: 56,
        top: 16,
        width: 37,
        turn: 9,
      },
      { garment: 'kurta', color: '#d6186c', trim: '#ffd35c', left: 6, top: 2, width: 57, turn: -7 },
      {
        garment: 'kolhapuris',
        color: '#c98f52',
        trim: '#7b4a21',
        left: 60,
        top: 73,
        width: 24,
        turn: -12,
      },
    ],
  },
  {
    cloth: 'mehndi',
    label: 'Mehndi',
    outfit: 'Marigold anarkali, pink dupatta, gold juttis.',
    reason: 'Marigold sings on green, and short sleeves keep the henna clean.',
    pieces: [
      {
        garment: 'anarkali',
        color: '#f29a1f',
        trim: '#c2185b',
        left: 2,
        top: 4,
        width: 66,
        turn: -5,
      },
      {
        garment: 'dupatta',
        color: '#e0337f',
        trim: '#ffd35c',
        left: 70,
        top: 2,
        width: 22,
        turn: 7,
      },
      {
        garment: 'juttis',
        color: '#e2b13c',
        trim: '#c2185b',
        left: 60,
        top: 73,
        width: 24,
        turn: 14,
      },
    ],
  },
  {
    cloth: 'reception',
    label: 'Reception',
    outfit: 'Ivory kurta, midnight Nehru jacket, embroidered juttis.',
    reason: 'The most formal pieces you own, dark over light for the evening.',
    pieces: [
      {
        garment: 'churidar',
        color: '#f7ecd9',
        trim: '#c9a961',
        left: 58,
        top: 14,
        width: 36,
        turn: 8,
      },
      { garment: 'kurta', color: '#f9efdd', trim: '#eedfc2', left: 6, top: 3, width: 57, turn: -4 },
      {
        garment: 'nehru',
        color: '#1d2a5b',
        trim: '#eab84f',
        left: 14.4,
        top: 5.2,
        width: 41,
        turn: -4,
      },
      {
        garment: 'juttis',
        color: '#9b6a1f',
        trim: '#ffe08a',
        left: 60,
        top: 74,
        width: 23,
        turn: -10,
      },
    ],
  },
  {
    cloth: 'college',
    label: 'College fest',
    outfit: 'White tee, black jeans, red-tab sneakers.',
    reason: 'You will be standing for hours. Keep it light and wear the good shoes.',
    pieces: [
      {
        garment: 'jeans',
        color: '#2b2d36',
        trim: '#8b90a3',
        left: 56,
        top: 14,
        width: 38,
        turn: 8,
      },
      { garment: 'tee', color: '#fbf6ec', trim: '#e4483a', left: 1, top: 6, width: 62, turn: -8 },
      {
        garment: 'sneakers',
        color: '#ffffff',
        trim: '#e4483a',
        left: 14,
        top: 68,
        width: 27,
        turn: 12,
      },
    ],
  },
  {
    cloth: 'interview',
    label: 'Interview',
    outfit: 'Navy blazer, white shirt, charcoal trousers, brown oxfords.',
    reason: 'Sharp without shouting. The shirt was last worn three weeks ago.',
    pieces: [
      {
        garment: 'trousers',
        color: '#3b3f4a',
        trim: '#2a2d36',
        left: 60,
        top: 6,
        width: 35,
        turn: 7,
      },
      {
        garment: 'shirt',
        color: '#ffffff',
        trim: '#e8eef6',
        left: 28,
        top: 30,
        width: 46,
        turn: 10,
      },
      {
        garment: 'blazer',
        color: '#24335f',
        trim: '#141d3a',
        left: 0,
        top: 1,
        width: 56,
        turn: -6,
      },
      {
        garment: 'oxfords',
        color: '#6b3a22',
        trim: '#c08a5e',
        left: 5,
        top: 69,
        width: 25,
        turn: -9,
      },
    ],
  },
];
