import { describe, expect, it } from 'vitest';
import { dateInIndia } from '../src/index.ts';

describe('dateInIndia', () => {
  it('is already the next day in India while it is late evening in UTC', () => {
    expect(dateInIndia(new Date('2026-11-30T18:29:59Z'))).toBe('2026-11-30');
    expect(dateInIndia(new Date('2026-11-30T18:30:00Z'))).toBe('2026-12-01');
  });
});
