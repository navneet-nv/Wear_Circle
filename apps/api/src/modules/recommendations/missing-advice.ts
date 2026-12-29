import { listWords, OUTFITS_PER_ANSWER, type ParsedOccasion, type Slot } from '@wearcircle/shared';
import type { Coverage } from './candidate-pools.ts';
import { styleWord } from './style-words.ts';

const NAMES: Partial<Record<Slot, string>> = {
  top: 'tops',
  bottom: 'bottoms',
  one_piece: 'one-piece outfits',
  footwear: 'shoes',
};
const CLOTHES: Slot[] = ['top', 'bottom', 'one_piece', 'footwear'];

type AdviceInput = {
  coverage: Record<Slot, Coverage>;
  outfitCount: number;
  occasion: Pick<ParsedOccasion, 'occasionType' | 'formalityTarget'>;
};

/**
 * What the wardrobe lacks for this occasion, or null. Written by code and not by the AI, because
 * code knows for certain what somebody owns.
 */
export function missingAdvice({ coverage, outfitCount, occasion }: AdviceInput): string | null {
  const style = styleWord(occasion);
  const namesOf = (...wanted: Coverage[]) =>
    listWords(
      CLOTHES.filter((slot) => wanted.includes(coverage[slot])).flatMap(
        (slot) => NAMES[slot] ?? [],
      ),
    );

  if (outfitCount === 0) {
    const has = (slot: Slot) => coverage[slot] === 'suitable' || coverage[slot] === 'closest';
    const hasClothes = has('one_piece') || (has('top') && has('bottom'));
    // With both and still no outfit, they do not go together: mojaris with a T-shirt
    const together = hasClothes ? 'clothes or shoes' : 'clothes and shoes';
    const lacking = hasClothes === has('footwear') ? together : hasClothes ? 'shoes' : 'clothes';
    return `Nothing you own makes a complete outfit for this yet. Adding ${style} ${lacking} would help most.`;
  }
  const closest = namesOf('closest');
  if (closest) {
    return `You have no ${style} ${closest} that go with this yet, so these outfits use the closest you own.`;
  }
  if (outfitCount < OUTFITS_PER_ANSWER) {
    const [count, fit] = outfitCount === 1 ? ['one outfit', 'fits'] : ['two outfits', 'fit'];
    return `Only ${count} in your wardrobe really ${fit} this. More ${style} clothes would give you more choice.`;
  }
  return null;
}
