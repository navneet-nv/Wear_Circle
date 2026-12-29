import type { Category, ParsedOccasion } from '@wearcircle/shared';
import { outfitColorScore } from './color.ts';
import { isFestive, isTaggedFor } from './occasion-traits.ts';
import { categoryIn, isTraditional, layerSuits, mainItems, type Outfit } from './outfit.ts';
import type { CandidateItem, Candidates } from './retrieval.ts';

export const MAX_OUTFITS = 500;
const MAX_ACCESSORIES = 2;
const FORMAL = 4;
const WARM = 3;

/**
 * Every top with every bottom and every pair of shoes, and every one-piece with every pair of
 * shoes. The lists come best first, and so do the outfits when there are too many.
 */
export function assembleOutfits(items: Candidates['items']): Outfit[] {
  const combinations: { rank: number; outfit: Outfit }[] = [];
  const add = (template: Outfit['template'], core: CandidateItem[], rank: number) =>
    combinations.push({ rank, outfit: { template, core, layer: null, accessories: [] } });

  items.footwear.forEach((shoes, shoeRank) => {
    items.one_piece.forEach((onePiece, rank) => {
      add('one_piece', [onePiece, shoes], rank + shoeRank);
    });
    items.top.forEach((top, topRank) => {
      items.bottom.forEach((bottom, bottomRank) => {
        add('separates', [top, bottom, shoes], topRank + bottomRank + shoeRank);
      });
    });
  });
  return combinations
    .toSorted((a, b) => a.rank - b.rank)
    .slice(0, MAX_OUTFITS)
    .map(({ outfit }) => outfit);
}

/** The outfit with each layer that makes sense for it. */
export function withLayers(
  outfit: Outfit,
  layers: CandidateItem[],
  {
    occasionType,
    season,
    formalityTarget,
  }: Pick<ParsedOccasion, 'occasionType' | 'season' | 'formalityTarget'>,
): Outfit[] {
  // Nobody wears a jacket on the sofa
  if (occasionType === 'home') return [];
  const isWarmAlready = outfit.core.some(
    ({ attributes: { slot, warmth } }) => slot !== 'footwear' && warmth >= WARM,
  );
  const needsWarmth = season === 'winter' && !isWarmAlready;
  if (!needsWarmth && formalityTarget.min < FORMAL) return [];
  return layers
    .filter(({ attributes }) => layerSuits(attributes.category, outfit))
    .map((layer) => ({ ...outfit, layer }));
}

/** Accessories that need something to go with. All others go with anything. */
const NEEDS: Partial<Record<Category, (outfit: Outfit) => boolean>> = {
  tie: (outfit) => categoryIn(outfit, 'top') === 'shirt',
  pocket_square: (outfit) =>
    ['blazer', 'nehru_jacket'].includes(categoryIn(outfit, 'outerwear') ?? ''),
  belt: (outfit) =>
    ['jeans', 'trousers', 'chinos', 'shorts'].includes(categoryIn(outfit, 'bottom') ?? ''),
  dupatta: isTraditional,
  turban_safa: isTraditional,
  cap: ({ template }) => template === 'separates',
};

/** Whether an accessory can be worn with these clothes in this season. */
export function accessoryFits(
  { attributes: { category, warmth } }: CandidateItem,
  outfit: Outfit,
  { season, formalityTarget }: Pick<ParsedOccasion, 'season' | 'formalityTarget'>,
): boolean {
  const isHot = season === 'summer' || season === 'monsoon';
  if (isHot && warmth >= WARM) return false;
  if (category === 'cap' && (isTraditional(outfit) || formalityTarget.max >= FORMAL)) return false;
  return NEEDS[category]?.(outfit) ?? true;
}

/**
 * Adds up to two accessories of different kinds. Each has to be made for the occasion and go with
 * the clothes; colour decides between them. No accessory is better than a wrong one.
 */
export function addAccessories(
  outfit: Outfit,
  accessories: CandidateItem[],
  occasion: Pick<ParsedOccasion, 'occasionType' | 'season' | 'formalityTarget'>,
): Outfit {
  const { occasionType } = occasion;
  const fitting = accessories.filter(
    (item) => isTaggedFor(item.attributes, occasionType) && accessoryFits(item, outfit, occasion),
  );

  const clothes = mainItems(outfit).map(({ attributes }) => attributes);
  const mood = { isFestive: isFestive(occasionType) };
  const scored = fitting.map((item) => ({
    item,
    score: outfitColorScore([...clothes, item.attributes], mood),
  }));
  const chosen: CandidateItem[] = [];
  for (const { item } of scored.toSorted((a, b) => b.score - a.score)) {
    if (chosen.length === MAX_ACCESSORIES) break;
    const isNewKind = chosen.every(
      ({ attributes }) => attributes.category !== item.attributes.category,
    );
    if (isNewKind) chosen.push(item);
  }
  return { ...outfit, accessories: chosen };
}
