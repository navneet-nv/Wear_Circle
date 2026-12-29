import { SLOTS, type Category, type ItemAttributes, type Slot } from '@wearcircle/shared';
import type { Suggestion } from '../../src/modules/recommendations/engine.ts';
import type { CandidateItem } from '../../src/modules/recommendations/retrieval.ts';
import type { Scenario } from './scenarios.ts';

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
const BRIGHT = ['red', 'orange', 'yellow', 'pink'];

type Check = {
  /** The scenarios it is about. All of them if left out. */
  only?: string[];
  promise: string;
  /** What breaks the promise, in words. Nothing if it is kept. */
  problems: (pieces: CandidateItem[], suggestion: Suggestion) => string[];
};

const has = (pieces: CandidateItem[], slot: Slot) =>
  pieces.some(({ attributes }) => attributes.slot === slot);
const named = (pieces: CandidateItem[], test: (item: CandidateItem) => boolean) =>
  pieces.filter(test).map(({ attributes }) => attributes.name);
const inCategories = (pieces: CandidateItem[], categories: Category[]) =>
  named(pieces, ({ attributes }) => categories.includes(attributes.category));

/**
 * Written down again from what people expect, and not taken from the code that makes the outfits.
 * Otherwise a mistake in a rule would be a mistake in its check as well.
 */
const PER_OUTFIT: Check[] = [
  {
    promise: 'is complete',
    problems: (pieces) => {
      const separates = has(pieces, 'top') && has(pieces, 'bottom') && !has(pieces, 'one_piece');
      const onePiece = has(pieces, 'one_piece') && !has(pieces, 'top') && !has(pieces, 'bottom');
      const slots = SLOTS.filter((slot) => has(pieces, slot)).join(', ');
      return has(pieces, 'footwear') && (separates || onePiece) ? [] : [slots];
    },
  },
  {
    promise: 'is at most one dress level off',
    problems: (pieces, { occasion: { formalityTarget } }) =>
      named(pieces, ({ attributes: { slot, formality } }) => {
        const { min, max } = formalityTarget;
        return slot !== 'accessory' && (formality < min - 1 || formality > max + 1);
      }),
  },
  {
    promise: 'does not mix a western top with traditional bottoms',
    problems: (pieces) => {
      const top = pieces.find(({ attributes }) => attributes.slot === 'top');
      if (!top || TRADITIONAL.includes(top.attributes.category)) return [];
      return inCategories(pieces, ['churidar', 'dhoti', 'salwar', 'pajama', 'mojaris']);
    },
  },
  {
    only: ['wedding reception', 'winter wedding in Delhi', 'Hinglish', 'interview'],
    promise: 'has nothing far too casual',
    problems: (pieces) =>
      inCategories(pieces, ['shorts', 'track_pants', 'slippers', 'sports_shoes', 'tshirt', 'cap']),
  },
  {
    only: ['wedding reception', 'winter wedding in Delhi', 'Hinglish', 'Diwali', 'Eid'],
    promise: 'has something traditional',
    problems: (pieces) =>
      inCategories(pieces, TRADITIONAL).length > 0 ? [] : named(pieces, () => true),
  },
  {
    only: ['puja at home', 'funeral', 'office', 'interview'],
    promise: 'is modest',
    problems: (pieces) => inCategories(pieces, ['shorts', 'crop_top', 'tank_top']),
  },
  {
    only: ['funeral'],
    promise: 'has no bright colours',
    problems: (pieces) =>
      named(pieces, ({ attributes }) => BRIGHT.includes(attributes.colors[0]?.name ?? '')),
  },
  {
    only: ['interview', 'office'],
    promise: 'has no party clothes',
    problems: (pieces) => inCategories(pieces, ['sherwani_set', 'lehenga_set', 'track_pants']),
  },
  {
    only: ['beach trip', 'interview', 'Eid', 'Hinglish', 'puja at home', 'office', 'gym'],
    promise: 'is not too warm for summer or monsoon',
    problems: (pieces) =>
      named(pieces, ({ attributes: { slot, warmth } }) => slot !== 'footwear' && warmth >= 4),
  },
  {
    only: ['gym'],
    promise: 'is made for moving',
    problems: (pieces) => [
      ...named(pieces, ({ attributes }) => attributes.slot === 'one_piece'),
      ...named(
        pieces,
        ({ attributes: { slot, category } }) =>
          slot === 'footwear' && !['sports_shoes', 'sneakers'].includes(category),
      ),
    ],
  },
];

const WITH_TAGS = 2;

type Garment = Pick<ItemAttributes, 'slot' | 'formality' | 'occasions'>;

/** A top or one-piece that was made for the occasion and has the right dress level. */
function isMadeFor(garment: Garment, { occasion }: Suggestion): boolean {
  const { min, max } = occasion.formalityTarget;
  return (
    ['top', 'one_piece'].includes(garment.slot) &&
    garment.occasions.includes(occasion.occasionType) &&
    garment.formality >= min &&
    garment.formality <= max
  );
}

const piecesOf = ({ core, layer, accessories }: Suggestion['outfits'][number]) => [
  ...core,
  ...(layer ? [layer] : []),
  ...accessories,
];

/** Everything that is wrong with an answer, in words that can be read. */
export function findProblems(
  scenario: Scenario,
  suggestion: Suggestion,
  wardrobe: Garment[],
): string[] {
  const { occasion, outfits } = suggestion;
  const problems: string[] = [];
  if (!scenario.types.includes(occasion.occasionType)) {
    problems.push(`understood as ${occasion.occasionType}`);
  }
  if (outfits.length !== 3) problems.push(`${outfits.length} outfits instead of 3`);

  outfits.forEach((outfit, index) => {
    const pieces = piecesOf(outfit);
    for (const { only, promise, problems: find } of PER_OUTFIT) {
      if (only && !only.includes(scenario.name)) continue;
      const found = find(pieces, suggestion);
      if (found.length > 0)
        problems.push(`outfit ${index + 1} ${promise}: NO (${found.join(', ')})`);
    }
  });

  const cores = outfits.map(({ core }) => core.map(({ id }) => id));
  cores.forEach((core, index) => {
    for (const other of cores.slice(index + 1)) {
      if (core.every((id) => other.includes(id))) problems.push('the same outfit twice');
    }
  });
  // Two outfits around a garment made for the occasion, or as many as the wardrobe has
  const available = wardrobe.filter((garment) => isMadeFor(garment, suggestion)).length;
  const used = outfits.filter(({ core }) =>
    core.some(({ attributes }) => isMadeFor(attributes, suggestion)),
  ).length;
  if (used < Math.min(WITH_TAGS, available)) {
    problems.push(`only ${used} outfits use a garment made for the occasion, of ${available}`);
  }
  return problems;
}
