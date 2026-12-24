import { describe, expect, it } from 'vitest';
import { CLOTHS } from '../src/cloth/cloths';
import { OCCASIONS } from '../src/features/landing/occasions';
import { clothForHour } from '../src/features/home/cloth-for-hour';

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe('cloths', () => {
  it.each(Object.entries(CLOTHS))('%s keeps small text readable (WCAG AA)', (_name, cloth) => {
    expect(contrast(cloth.ink, cloth.base)).toBeGreaterThanOrEqual(4.5);
  });

  it('has one occasion for every cloth', () => {
    expect(OCCASIONS.map((occasion) => occasion.cloth).sort()).toEqual(Object.keys(CLOTHS).sort());
  });

  it('picks a cloth for every hour of the day', () => {
    const day = Array.from({ length: 24 }, (_, hour) => clothForHour(hour));
    expect(new Set(day).size).toBe(5);
    expect([clothForHour(9), clothForHour(21)]).toEqual(['haldi', 'reception']);
  });
});
