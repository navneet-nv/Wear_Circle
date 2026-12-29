import { describe, expect, it } from 'vitest';
import { dayInWords } from '../src/lib/days';

describe('dayInWords', () => {
  it.each([
    ['2026-12-29', 'today'],
    ['2026-12-30', 'tomorrow'],
    ['2026-12-28', 'yesterday'],
    ['2026-12-12', 'Sat, 12 Dec'],
    // Another year is named, even if it starts in two days
    ['2026-12-31', 'Thu, 31 Dec'],
    ['2027-02-14', '14 Feb 2027'],
    ['2025-12-29', '29 Dec 2025'],
  ])('%s is %s', (day, expected) => {
    expect(dayInWords(day, '2026-12-29')).toBe(expected);
  });

  it('knows that tomorrow can be in another year', () => {
    expect(dayInWords('2027-01-01', '2026-12-31')).toBe('tomorrow');
  });
});
