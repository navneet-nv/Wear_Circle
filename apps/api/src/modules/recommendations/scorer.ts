import { SCORE_POINTS, type ParsedOccasion, type ScorePart, type Slot } from '@wearcircle/shared';
import { isOneOf, namesColor, outfitColorScore } from './color.ts';
import { isRuledOut } from './item-rules.ts';
import { isFestive, isTaggedFor } from './occasion-traits.ts';
import { categoryIn, layerSuits, mainItems, suits, type Outfit } from './outfit.ts';
import type { CandidateItem } from './retrieval.ts';

export type Score = { total: number; breakdown: Record<ScorePart, number> };

export type ScoreContext = {
  /** IDs of items worn within a week of the occasion, before or after it. */
  wornRecently: ReadonlySet<string>;
  /** IDs of items worn to the same type of occasion within 60 days of it. */
  wornToSameOccasion: ReadonlySet<string>;
  /** Average rating, -1 to 1, of earlier outfits with both items. Keys come from `pairKey`. */
  pairRatings: ReadonlyMap<string, number>;
};

const OUTSIDE_TARGET = 0.25;
const PREFERRED_COLOR_SHARE = 0.3;
const CLOTHES: Slot[] = ['top', 'bottom', 'one_piece'];
// Not known, or no opinion yet: neither good nor bad
const NEUTRAL = 0.5;
// The range in which real clothes and occasions differ. Measured with text-embedding-3-small.
const UNRELATED = 0.2;
const PERFECT_MATCH = 0.45;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mean = (values: number[]) =>
  values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const share = (items: CandidateItem[], test: (item: CandidateItem) => boolean) =>
  mean(items.map((item) => (test(item) ? 1 : 0))) ?? 0;

export const pairKey = (a: string, b: string): string => [a, b].toSorted().join('+');

function formalityFit(items: CandidateItem[], { min, max }: ParsedOccasion['formalityTarget']) {
  const middle = (min + max) / 2;
  const fits = items.map(({ attributes: { formality } }) => {
    const isOutside = formality < min || formality > max;
    return clamp(1 - Math.abs(formality - middle) / 4 - (isOutside ? OUTSIDE_TARGET : 0));
  });
  return mean(fits) ?? 0;
}

function colorFit(items: CandidateItem[], { occasionType, preferColors }: ParsedOccasion) {
  const attributes = items.map((item) => item.attributes);
  const harmony = outfitColorScore(attributes, { isFestive: isFestive(occasionType) });
  const wanted = preferColors.filter(namesColor);
  if (wanted.length === 0) return harmony;
  // A yellow jacket or yellow shoes do not make an outfit for a haldi
  const isPreferred = attributes.some(
    ({ slot, colors: [main] }) => CLOTHES.includes(slot) && main && isOneOf(main, wanted),
  );
  return harmony * (1 - PREFERRED_COLOR_SHARE) + (isPreferred ? PREFERRED_COLOR_SHARE : 0);
}

function similarityFit(items: CandidateItem[]) {
  const known = items.flatMap(({ similarity }) => (similarity === null ? [] : [similarity]));
  const average = mean(known);
  if (average === null) return NEUTRAL;
  return clamp((average - UNRELATED) / (PERFECT_MATCH - UNRELATED));
}

/** Shoes say little about warmth, so only clothes count. */
function seasonFit({ core, layer }: Outfit, season: ParsedOccasion['season']) {
  const warmthOf = (slots: string[]) =>
    core.find(({ attributes }) => slots.includes(attributes.slot))?.attributes.warmth;
  const upper = warmthOf(['top', 'one_piece']) ?? 1;
  const lower = warmthOf(['bottom', 'one_piece']) ?? upper;

  if (season === 'all') return 1;
  if (season === 'winter') {
    // Two things on top of each other are a step warmer than the warmer one
    const withLayer = layer ? Math.max(upper, layer.attributes.warmth) + 1 : upper;
    // Jeans are warm enough, shorts are not
    return (2 * clamp((withLayer - 1) / 2) + clamp(lower - 1)) / 3;
  }
  // One sweater is enough to spoil a day at the beach
  const warmest = Math.max(upper, lower, layer?.attributes.warmth ?? 1);
  return 1 - clamp((warmest - 2) / 2);
}

function freshnessFit(items: CandidateItem[], { wornRecently, wornToSameOccasion }: ScoreContext) {
  const shareIn = (ids: ReadonlySet<string>) => share(items, ({ id }) => ids.has(id));
  return 1 - (shareIn(wornRecently) + shareIn(wornToSameOccasion)) / 2;
}

function feedbackFit(items: CandidateItem[], { pairRatings }: ScoreContext) {
  const ratings = items.flatMap((a, index) =>
    items.slice(index + 1).flatMap((b) => pairRatings.get(pairKey(a.id, b.id)) ?? []),
  );
  return clamp((1 + (mean(ratings) ?? 0)) / 2);
}

const SHAPES: Record<Outfit['template'], string> = {
  separates: 'bottom+footwear+top',
  one_piece: 'footwear+one_piece',
};

/** The last line of defence: a wrong outfit gets 0 however it was put together. */
function breaksRules(outfit: Outfit, occasion: ParsedOccasion) {
  const { template, core, layer, accessories } = outfit;
  const shape = core.map(({ attributes }) => attributes.slot).toSorted();
  if (shape.join('+') !== SHAPES[template]) return true;
  const garment = categoryIn(outfit, 'top') ?? categoryIn(outfit, 'one_piece');
  for (const piece of [categoryIn(outfit, 'bottom'), categoryIn(outfit, 'footwear')]) {
    if (piece && garment && !suits(piece, garment, occasion.occasionType)) return true;
  }
  if (layer && !layerSuits(layer.attributes.category, outfit)) return true;
  return [...core, ...(layer ? [layer] : []), ...accessories].some(({ attributes }) =>
    isRuledOut(attributes, occasion),
  );
}

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** How well an outfit suits an occasion, 0 to 100, and why. The same input gives the same score. */
export function scoreOutfit(
  outfit: Outfit,
  occasion: ParsedOccasion,
  context: ScoreContext,
): Score {
  const items = mainItems(outfit);
  const isAllowed = !breaksRules(outfit, occasion);
  const points = (part: ScorePart, fit: number) =>
    isAllowed ? oneDecimal(fit * SCORE_POINTS[part]) : 0;

  const breakdown = {
    formality: points('formality', formalityFit(items, occasion.formalityTarget)),
    color: points('color', colorFit(items, occasion)),
    occasion: points(
      'occasion',
      share(items, ({ attributes }) => isTaggedFor(attributes, occasion.occasionType)),
    ),
    similarity: points('similarity', similarityFit(items)),
    season: points('season', seasonFit(outfit, occasion.season)),
    freshness: points('freshness', freshnessFit(items, context)),
    feedback: points('feedback', feedbackFit(items, context)),
  };
  const total = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  return { total: oneDecimal(total), breakdown };
}
