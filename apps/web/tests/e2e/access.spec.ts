import { expect, test } from '@playwright/test';
import {
  choosePhotos,
  expectNoAccessibilityProblems,
  newEmail,
  photo,
  signedInUser,
} from './helpers';

test('a link to a page survives signing in and agreeing', async ({ page }) => {
  await page.goto('/app/wardrobe?slot=footwear');
  await page.getByLabel('Email address').fill(newEmail());
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Before you go on' })).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Wardrobe', exact: true })).toBeVisible();
  expect(page.url()).toContain('/app/wardrobe?slot=footwear');
});

test('nobody sees the clothes of somebody else', async ({ page, browser, request }) => {
  await signedInUser(page, request);
  await page.goto('/app/wardrobe');
  await page.getByRole('button', { name: 'Add clothes' }).first().click();
  await choosePhotos(page, [photo('shirt')]);
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('link', { name: 'White party shirt' }).click();
  await expect(page.getByText('When to wear it')).toBeVisible();
  const address = page.url();

  const other = await browser.newContext({ serviceWorkers: 'block' });
  const theirPage = await other.newPage();
  await signedInUser(theirPage, request);
  await theirPage.goto(address);
  await expect(theirPage.getByText('This item is not in your wardrobe')).toBeVisible();
  await expect(theirPage.getByText('White party shirt')).toHaveCount(0);
  await theirPage.goto('/app/wardrobe');
  await expect(theirPage.getByRole('heading', { name: 'Wardrobe', exact: true })).toBeVisible();
  await expect(theirPage.getByText('White party shirt')).toHaveCount(0);
  await other.close();
});

test('a photo without clothes says so and can be deleted', async ({ page, request }) => {
  await signedInUser(page, request);
  await page.goto('/app/wardrobe');
  await page.getByRole('button', { name: 'Add clothes' }).first().click();
  await choosePhotos(page, [photo('wall')]);
  await page.getByRole('button', { name: 'Done' }).click();
  const card = page.getByRole('listitem').filter({ has: page.getByAltText('Your photo') });
  await expect(card.getByRole('button', { name: /delete/i })).toBeVisible();
  await expectNoAccessibilityProblems(page);
});

for (const address of ['/', '/privacy', '/terms', '/delete-account', '/sign-in']) {
  test(`${address} opens for everybody and has no accessibility problems`, async ({ page }) => {
    await page.goto(address);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoAccessibilityProblems(page);
  });
}
