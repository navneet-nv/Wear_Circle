import { describe, expect, it } from 'vitest';
import { ParsedOccasionSchema, RecommendRequestSchema } from '../src/index.ts';

describe('RecommendRequestSchema', () => {
  it('needs only the text, and trims it', () => {
    expect(RecommendRequestSchema.parse({ text: '  dost ki party ' })).toEqual({
      text: 'dost ki party',
    });
  });

  it('accepts every detail', () => {
    const body = {
      text: 'Wedding reception',
      date: '2026-12-31',
      timeOfDay: 'evening',
      city: 'Silchar',
      setting: 'indoor',
    };
    expect(RecommendRequestSchema.parse(body)).toEqual(body);
  });

  it.each([
    ['no text', {}],
    ['a text that is too short once trimmed', { text: ' hi   ' }],
    ['a text that is too long', { text: 'a'.repeat(501) }],
    ['a date that does not exist', { text: 'party', date: '2026-02-30' }],
    ['a date with a time', { text: 'party', date: '2026-02-20T10:00:00Z' }],
    ['a time of day we do not know', { text: 'party', timeOfDay: 'noon' }],
    ['"unknown" as a choice', { text: 'party', setting: 'unknown' }],
    ['a blank city', { text: 'party', city: ' ' }],
    ['an unknown key', { text: 'party', userId: 'someone-else' }],
  ])('rejects %s', (_label, body) => {
    expect(RecommendRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('ParsedOccasionSchema', () => {
  const occasion = {
    occasionType: 'wedding',
    formalityTarget: { min: 4, max: 5 },
    setting: 'unknown',
    timeOfDay: 'evening',
    season: 'winter',
    audience: 'mixed',
    preferColors: ['navy'],
    avoidColors: [],
    comfortPriority: 'medium',
    summary: 'A festive evening wedding.',
  };

  it('accepts an occasion with and without the optional notes', () => {
    expect(ParsedOccasionSchema.parse(occasion)).toEqual(occasion);
    const notes = { culturalContext: 'haldi', dressCodeNotes: 'Wear yellow' };
    expect(ParsedOccasionSchema.parse({ ...occasion, ...notes })).toMatchObject(notes);
  });

  it('accepts a single formality level', () => {
    const formalityTarget = { min: 5, max: 5 };
    expect(ParsedOccasionSchema.safeParse({ ...occasion, formalityTarget }).success).toBe(true);
  });

  it.each([
    ['min above max', { formalityTarget: { min: 5, max: 4 } }],
    ['a level outside 1 to 5', { formalityTarget: { min: 0, max: 6 } }],
    ['a level between two others', { formalityTarget: { min: 2.5, max: 3 } }],
    ['an occasion we do not know', { occasionType: 'haldi' }],
    ['an empty summary', { summary: '' }],
    ['an unknown key', { itemIds: ['1'] }],
  ])('rejects %s', (_label, change) => {
    expect(ParsedOccasionSchema.safeParse({ ...occasion, ...change }).success).toBe(false);
  });
});
