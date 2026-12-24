import { describe, expect, it } from 'vitest';
import { decodeCursor, encodeCursor } from '../src/lib/cursor.ts';
import { AppError } from '../src/lib/errors.ts';

const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
const id = '665000000000000000000001';

describe('cursor', () => {
  it('survives a round trip', () => {
    const cursor = { createdAt: new Date('2026-12-25T10:00:00.123Z'), id };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it.each([
    ['random text', 'not-a-cursor'],
    ['a missing ID', encode({ createdAt: '2026-12-25T10:00:00.000Z' })],
    ['a bad date', encode({ createdAt: 'yesterday', _id: id })],
    ['a query operator', encode({ createdAt: { $gt: '' }, _id: id })],
  ])('answers 400 for %s', (_label, value) => {
    expect(() => decodeCursor(value)).toThrow(AppError);
    expect(() => decodeCursor(value)).toThrow(expect.objectContaining({ status: 400 }));
  });
});
