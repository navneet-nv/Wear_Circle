import {
  listWords,
  OUTFITS_PER_ANSWER,
  SCORE_POINTS,
  type ParsedOccasion,
  type ScorePart,
} from '@wearcircle/shared';
import { isNeutral, isStrong } from './color.ts';
import type { ScoredOutfit } from './outfit-ranking.ts';
import { isTraditional } from './outfit.ts';
import type { ExplainedOutfit } from './reranker.ts';
import { styleWord } from './style-words.ts';

// A part that got at least this share of its points is worth mentioning
const GOOD = 0.7;
const REASONS = 3;

const mainColors = ({ core }: ScoredOutfit) =>
  core.flatMap(({ attributes: { colors } }) => colors.slice(0, 1));

/** Titles that are true for an outfit, the most telling first. The last ones always fit. */
function titlesFor(outfit: ScoredOutfit, occasion: ParsedOccasion): string[] {
  const colors = mainColors(outfit);
  return [
    ...(isTraditional(outfit) ? ['Traditional pick'] : []),
    ...(outfit.layer ? ['Smart layers'] : []),
    ...(colors.some(isStrong) ? ['Bold colours'] : []),
    ...(occasion.comfortPriority === 'high' ? ['Comfort pick'] : []),
    ...(colors.every(isNeutral) ? ['Quiet classic'] : []),
    'Safe choice',
    'Another good option',
    'One more idea',
  ];
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Turns the points into sentences. Says only what the points show. */
function reasonFor(outfit: ScoredOutfit, occasion: ParsedOccasion): string {
  const isGood = (part: ScorePart) => outfit.score.breakdown[part] >= SCORE_POINTS[part] * GOOD;
  const colors = [...new Set(mainColors(outfit).map(({ name }) => name.toLowerCase()))].slice(0, 2);
  const sentences = [
    isGood('formality') && `It matches the ${styleWord(occasion)} dress code.`,
    isGood('color') &&
      (colors.length > 1
        ? `${capitalise(listWords(colors))} go well together.`
        : `Everything in ${colors.join()} looks calm and tidy.`),
    isGood('occasion') && 'The pieces are made for this kind of occasion.',
    occasion.season !== 'all' && isGood('season') && `It is right for ${occasion.season} weather.`,
  ].filter((sentence) => sentence !== false);
  if (sentences.length === 0) return 'This is the closest you have for this occasion.';
  return sentences.slice(0, REASONS).join(' ');
}

/** A title and a reason made from the points. The title is none of those already used. */
export function describeOutfit(
  outfit: ScoredOutfit,
  occasion: ParsedOccasion,
  usedTitles: ReadonlySet<string>,
): ExplainedOutfit {
  const title = titlesFor(outfit, occasion).find((name) => !usedTitles.has(name));
  return { ...outfit, title: title ?? 'Outfit idea', reason: reasonFor(outfit, occasion) };
}

/** The answer without the AI: the outfits with the most points, explained by their points. */
export function explainWithoutAi(
  finalists: ScoredOutfit[],
  occasion: ParsedOccasion,
): ExplainedOutfit[] {
  const used = new Set<string>();
  return finalists.slice(0, OUTFITS_PER_ANSWER).map((outfit) => {
    const described = describeOutfit(outfit, occasion, used);
    used.add(described.title);
    return described;
  });
}
