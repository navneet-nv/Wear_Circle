import type { Outfit, Recommendation } from '@wearcircle/shared';
import { readyItem } from './items';

export const outfit = (changes: Partial<Outfit> = {}): Outfit => ({
  template: 'separates',
  items: [
    readyItem({ name: 'White shirt' }),
    readyItem({ name: 'Black trousers', slot: 'bottom', category: 'trousers' }),
    readyItem({ name: 'Brown loafers', slot: 'footwear', category: 'loafers' }),
  ],
  isComplete: true,
  title: 'Classic festive',
  reason: 'The white shirt and black trousers are dressy enough for a hall.',
  score: 80,
  rating: null,
  worn: null,
  scoreBreakdown: {
    formality: 30,
    color: 12,
    occasion: 5,
    similarity: 3,
    season: 10,
    freshness: 5,
    feedback: 2.5,
  },
  ...changes,
});

export const recommendation = (changes: Partial<Recommendation> = {}): Recommendation => ({
  id: 'b'.repeat(24),
  input: { text: 'Cousin’s wedding reception' },
  occasion: {
    occasionType: 'reception',
    formalityTarget: { min: 4, max: 5 },
    setting: 'indoor',
    timeOfDay: 'evening',
    season: 'winter',
    audience: 'mixed',
    preferColors: [],
    avoidColors: [],
    comfortPriority: 'medium',
    summary: 'A formal evening reception.',
  },
  outfits: [
    outfit(),
    outfit({ title: 'Green and gold', reason: 'The gold border catches the light.' }),
    outfit({ title: 'Easy layers', reason: 'Warm enough for a long evening.' }),
  ],
  missingAdvice: null,
  engine: { mode: 'llm' },
  createdAt: '2026-12-29T00:00:00.000Z',
  ...changes,
});
