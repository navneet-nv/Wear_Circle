import { ParsedOccasionSchema, type RecommendRequest } from '@wearcircle/shared';
import { describe, expect, it } from 'vitest';
import { parseWithRules } from '../../src/modules/recommendations/occasion-rules.ts';

const DECEMBER = new Date('2026-12-29T06:00:00Z');
const parse = (input: RecommendRequest) => parseWithRules(input, DECEMBER);

describe('parseWithRules', () => {
  it.each([
    // English
    ["Friend's brother's wedding reception, evening, banquet hall", 'reception', 4, 5],
    ['My cousin is getting married in Jaipur', 'wedding', 4, 5],
    ["Family function at nani's house", 'family_gathering', 3, 4],
    ['College fest', 'college', 2, 3],
    ['Party with friends', 'party', 3, 4],
    ['Going home from hostel by train', 'travel', 2, 3],
    ['Going home from hostel', 'travel', 2, 3],
    ['Job interview at a bank', 'interview', 4, 5],
    ['First date at a cafe', 'date', 3, 4],
    ['Beach trip to Goa', 'travel', 2, 3],
    ['Regular day at the office', 'office', 3, 4],
    ['Gym in the morning', 'sports', 1, 2],
    ["Funeral of a neighbour's father", 'funeral', 2, 3],
    ['Movie at the mall', 'casual_outing', 2, 3],
    // Hinglish
    ['dost ki shaadi hai', 'wedding', 4, 5],
    ['bhai ki sagai', 'engagement', 4, 5],
    ['nani ke ghar function hai', 'family_gathering', 3, 4],
    ['dost ki party', 'party', 3, 4],
    ['ghar pe puja hai subah', 'religious_ceremony', 3, 4],
    ['antim sanskar mein jaana hai', 'funeral', 2, 3],
    ['bahar ja raha hu', 'casual_outing', 2, 3],
    ['kal ghar ja raha hu', 'travel', 2, 3],
    ['aaj ghar pe hi hu', 'home', 1, 2],
    ['Diwali ki raat', 'festival', 3, 4],
    ['Holi khelne', 'festival', 1, 2],
    ['haldi hai didi ki', 'wedding', 2, 3],
    ['mehendi function', 'wedding', 3, 4],
    // The word that decides the clothes wins, wherever it stands
    ["College friend's wedding", 'wedding', 4, 5],
    ['Taking the train to a wedding', 'wedding', 4, 5],
    ['Office Diwali party', 'festival', 3, 4],
    ['Wedding shopping with mom', 'casual_outing', 2, 3],
    ["My parents' 25th wedding anniversary", 'family_gathering', 3, 4],
    ["Dadaji's death anniversary puja", 'funeral', 2, 3],
    ['Durga puja pandal', 'festival', 3, 4],
    ['Work from home', 'home', 1, 2],
    // Words inside other words, or with another meaning, do not count
    ['Running late for office', 'office', 3, 4],
    ['The date is not fixed, just lunch', 'casual_outing', 2, 3],
    ['Homework in the library', 'college', 2, 3],
    // Nothing to go by
    ['kuch bhi', 'other', 2, 3],
    ['शादी', 'other', 2, 3],
    ['!!! ???', 'other', 2, 3],
  ] as const)('%s → %s, %i to %i', (text, occasionType, min, max) => {
    const occasion = parse({ text });
    expect(occasion).toMatchObject({ occasionType, formalityTarget: { min, max } });
    expect(ParsedOccasionSchema.parse(occasion)).toEqual(occasion);
  });

  it('ignores capitals, accents, punctuation and extra spaces', () => {
    expect(parse({ text: '  DOST   ki---SHÁADI!! ' }).occasionType).toBe('wedding');
  });

  it('knows the colours and customs of ceremonies', () => {
    expect(parse({ text: 'haldi' })).toMatchObject({
      culturalContext: 'haldi',
      preferColors: ['yellow'],
      comfortPriority: 'high',
    });
    const funeral = parse({ text: 'funeral' });
    expect(funeral.preferColors).toContain('white');
    expect(funeral.avoidColors).toContain('red');
    expect(parse({ text: 'office' })).not.toHaveProperty('culturalContext');
  });

  it('reads the time and the place from the text, and says "unknown" otherwise', () => {
    const text = 'Reception, shaam ko, banquet hall';
    expect(parse({ text })).toMatchObject({ timeOfDay: 'evening', setting: 'indoor' });
    expect(parse({ text: 'Reception' })).toMatchObject({
      timeOfDay: 'unknown',
      setting: 'unknown',
    });
  });

  it('lets the choices of the user win over the text', () => {
    const occasion = parse({
      text: 'evening party in a hall',
      timeOfDay: 'night',
      setting: 'mixed',
    });
    expect(occasion).toMatchObject({ timeOfDay: 'night', setting: 'mixed' });
  });

  it('takes the season from the chosen date, or from today', () => {
    expect(parse({ text: 'party' }).season).toBe('winter');
    expect(parse({ text: 'party', date: '2027-05-10' }).season).toBe('summer');
    expect(parse({ text: 'party', date: '2027-05-10', city: 'Manali' }).season).toBe('all');
  });
});
