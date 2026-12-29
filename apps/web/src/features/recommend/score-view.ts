import { SCORE_POINTS, type Outfit, type ParsedOccasion, type ScorePart } from '@wearwise/shared';

const LABELS: Partial<Record<ScorePart, string>> = {
  formality: 'Dress code',
  color: 'Colours',
  occasion: 'Made for the occasion',
  similarity: 'Fits what you described',
  season: 'Right for the season',
  // Freshness and ratings follow with the wear log. Until then every outfit has the same.
};

export type ScoreRow = { label: string; share: number; word: string };

function wordFor(share: number): string {
  if (share >= 0.8) return 'Great';
  if (share >= 0.55) return 'Good';
  return share >= 0.3 ? 'Fair' : 'Weak';
}

/** The points of an outfit as words and bars. Leaves out a season when any would do. */
export function scoreRows(
  { scoreBreakdown }: Pick<Outfit, 'scoreBreakdown'>,
  { season }: Pick<ParsedOccasion, 'season'>,
): ScoreRow[] {
  const parts = Object.entries(LABELS) as [ScorePart, string][];
  return parts
    .filter(([part]) => part !== 'season' || season !== 'all')
    .map(([part, label]) => {
      const share = Math.min(1, scoreBreakdown[part] / SCORE_POINTS[part]);
      return { label, share, word: wordFor(share) };
    });
}
