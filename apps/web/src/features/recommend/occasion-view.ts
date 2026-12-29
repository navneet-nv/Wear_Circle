import type { OccasionType, ParsedOccasion } from '@wearcircle/shared';
import type { ClothName } from '@/cloth/cloths';
import { toWords } from '@/features/wardrobe/labels';

const CLOTHS: Record<OccasionType, ClothName> = {
  wedding: 'reception',
  reception: 'reception',
  engagement: 'reception',
  party: 'reception',
  date: 'reception',
  festival: 'haldi',
  religious_ceremony: 'haldi',
  family_gathering: 'mehndi',
  office: 'interview',
  interview: 'interview',
  // The quietest cloth there is
  funeral: 'interview',
  college: 'college',
  casual_outing: 'college',
  travel: 'college',
  sports: 'college',
  home: 'college',
  other: 'college',
};

/** The textile that belongs to an occasion. A haldi and a mehndi have their own. */
export function clothFor({ occasionType, culturalContext = '' }: ParsedOccasion): ClothName {
  if (/\bhaldi\b/i.test(culturalContext)) return 'haldi';
  if (/\bmeh(e|a)?ndi\b/i.test(culturalContext)) return 'mehndi';
  return CLOTHS[occasionType];
}

const LONGEST_TITLE = 24;

/** "Haldi" says more than "Wedding", as long as it is a name and not a sentence. */
export function occasionTitle({ occasionType, culturalContext }: ParsedOccasion): string {
  if (culturalContext && culturalContext.length <= LONGEST_TITLE) return toWords(culturalContext);
  return occasionType === 'other' ? 'Your outfits' : toWords(occasionType);
}

const DRESS_LEVELS = ['Relaxed', 'Casual', 'Smart-casual', 'Semi-formal', 'Formal'];
const SETTINGS = { indoor: 'Indoors', outdoor: 'Outdoors', mixed: 'Indoors and outdoors' };

/** What we understood, in a few words. What nobody said is left out. */
export function occasionFacts(occasion: ParsedOccasion): string[] {
  const { formalityTarget, timeOfDay, setting, season } = occasion;
  return [
    DRESS_LEVELS[formalityTarget.max - 1] ?? 'Smart-casual',
    ...(timeOfDay === 'unknown' ? [] : [toWords(timeOfDay)]),
    ...(setting === 'unknown' ? [] : [SETTINGS[setting]]),
    ...(season === 'all' ? [] : [toWords(season)]),
  ];
}
