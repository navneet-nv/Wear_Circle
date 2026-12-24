import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { PaginatedSchema, UpdateMeSchema, UserProfileSchema } from '../src/index.ts';

const profile = { wardrobeSection: 'both', stylePrefs: ['minimal'], avoidColors: [] };

describe('UserProfileSchema', () => {
  it('accepts a valid profile', () => {
    expect(UserProfileSchema.parse(profile)).toEqual(profile);
  });
  it('rejects unknown keys', () => {
    expect(UserProfileSchema.safeParse({ ...profile, isAdmin: true }).success).toBe(false);
  });
  it('rejects an unknown wardrobe section', () => {
    expect(UserProfileSchema.safeParse({ ...profile, wardrobeSection: 'kids' }).success).toBe(
      false,
    );
  });
});

describe('UpdateMeSchema', () => {
  it.each([
    ['name, trimmed', { name: '  Asha ' }],
    ['part of the profile', { profile: { city: 'Silchar' } }],
    ['clearing the city', { profile: { city: null } }],
    ['finishing onboarding', { onboardingCompleted: true }],
  ])('accepts %s', (_label, body) => {
    expect(UpdateMeSchema.safeParse(body).success).toBe(true);
  });
  it.each([
    ['an empty body', {}],
    ['a blank name', { name: '   ' }],
    ['an unknown key', { name: 'Asha', role: 'admin' }],
    ['an unknown nested key', { profile: { $set: 1 } }],
    ['a client-chosen userId', { userId: 'someone-else' }],
  ])('rejects %s', (_label, body) => {
    expect(UpdateMeSchema.safeParse(body).success).toBe(false);
  });
});

describe('PaginatedSchema', () => {
  const Page = PaginatedSchema(z.number());
  it('validates items and the cursor', () => {
    expect(Page.safeParse({ data: [1, 2], nextCursor: null }).success).toBe(true);
    expect(Page.safeParse({ data: ['x'], nextCursor: null }).success).toBe(false);
  });
  it('rejects unknown keys', () => {
    expect(Page.safeParse({ data: [], nextCursor: null, total: 3 }).success).toBe(false);
  });
});
