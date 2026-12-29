import { describe, expect, it } from 'vitest';
import { seasonAtPlace, seasonInIndia } from '../../src/modules/recommendations/season.ts';

describe('seasonInIndia', () => {
  it.each([
    ['2026-02-28', 'winter'],
    ['2026-03-01', 'summer'],
    ['2026-06-30', 'summer'],
    ['2026-07-01', 'monsoon'],
    ['2026-09-30', 'monsoon'],
    ['2026-10-01', 'all'],
    ['2026-11-30', 'all'],
    ['2026-12-01', 'winter'],
    ['2027-01-01', 'winter'],
  ])('%s is %s', (date, season) => {
    expect(seasonInIndia(date)).toBe(season);
  });
});

describe('seasonAtPlace', () => {
  it.each([
    ['summer', 'all'],
    ['all', 'winter'],
    ['winter', 'winter'],
    ['monsoon', 'monsoon'],
  ] as const)('makes %s in a hill town %s', (season, expected) => {
    expect(seasonAtPlace(season, { text: 'Shimla trip in June' })).toBe(expected);
    expect(seasonAtPlace(season, { text: 'party', city: 'Shillong' })).toBe(expected);
  });

  it('changes nothing anywhere else', () => {
    expect(seasonAtPlace('summer', { text: 'Lehenga shopping', city: 'Silchar' })).toBe('summer');
  });
});
