import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { DataExportSchema } from '@wearcircle/shared';
import { API, choosePhotos, expectNoAccessibilityProblems, newEmail, OUTFIT } from './helpers';

test('from the first visit to a deleted account', async ({ page, request }) => {
  const menu = page.getByRole('navigation', { name: 'Main' });

  await test.step('sign up', async () => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Start your wardrobe' }).first().click();
    await page.getByLabel('Email address').fill(newEmail());
    await page.getByRole('button', { name: 'Create account' }).click();
  });

  await test.step('welcome steps, with consent', async () => {
    await expect(page.getByRole('heading', { name: 'Welcome to WearCircle' })).toBeVisible();
    await expectNoAccessibilityProblems(page);
    await page.getByLabel('Your name').fill('Asha');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Please agree first.')).toBeVisible();
    await page.getByRole('checkbox', { name: /I am 18 or older/ }).check();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'What is your style?' })).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('heading', { name: 'Add your first clothes' })).toBeVisible();
  });

  await test.step('add three pieces', async () => {
    await page.getByRole('button', { name: 'Add clothes' }).click();
    await choosePhotos(page, OUTFIT);
    await expect(page.getByText('Added 3 of 3')).toBeVisible();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Go to your wardrobe' }).click();
    for (const name of ['White party shirt', 'Black trousers', 'Brown loafers']) {
      await expect(page.getByRole('link', { name })).toBeVisible();
    }
    // The photo itself has arrived as well, not only its description
    const shirt = page.getByAltText('Your photo of: White party shirt');
    await expect
      .poll(() => shirt.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
    await expectNoAccessibilityProblems(page);
  });

  await test.step('ask for an outfit, like it and wear it', async () => {
    await menu.getByRole('link', { name: 'Recommend' }).click();
    await page.getByRole('textbox').first().fill('Party with friends tonight');
    await page.getByRole('button', { name: 'Get outfits' }).click();
    const outfit = page.getByRole('article').first();
    await expect(outfit.getByRole('heading', { name: /^Choice/ })).toBeVisible();
    await expectNoAccessibilityProblems(page);
    const like = outfit.getByRole('button', { name: 'I like this outfit' });
    await like.click();
    await expect(like).toHaveAttribute('aria-pressed', 'true');
    await outfit.getByRole('button', { name: 'I’ll wear this' }).click();
    await expect(outfit.getByText('You’re wearing this today')).toBeVisible();
  });

  await test.step('find it in the history', async () => {
    await menu.getByRole('link', { name: 'History' }).click();
    await expect(page.getByText('Party with friends tonight')).toBeVisible();
    await page.getByRole('tab', { name: 'Worn' }).click();
    await expect(page.getByRole('link', { name: /See the outfit ideas/ })).toBeVisible();
    await expectNoAccessibilityProblems(page);
  });

  const userId = await test.step('download everything', async () => {
    await menu.getByRole('link', { name: 'Profile' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download my data' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(/^wearcircle-.*\.json$/);
    const data = DataExportSchema.parse(JSON.parse(await readFile(await file.path(), 'utf8')));
    expect(data.account.name).toBe('Asha');
    expect(data.items).toHaveLength(3);
    expect(data.recommendations[0]?.input.text).toBe('Party with friends tonight');
    expect(data.recommendations[0]?.outfits[0]?.rating).toBe(1);
    expect(data.wearLogs).toHaveLength(1);
    await expectNoAccessibilityProblems(page);
    // The message about the download stays while a mouse is on it. A finger would be gone by now.
    await page.mouse.move(0, 0);
    return data.account.id;
  });

  const left = async () => (await request.get(`${API}/left/${userId}`)).json() as Promise<unknown>;

  await test.step('delete the account, with nothing left', async () => {
    const all = { users: 1, items: 3, recommendations: 1, wearLogs: 1, photos: 3 };
    expect(await left()).toEqual(all);
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await page.getByLabel('Type DELETE to confirm').fill('DELETE');
    await page.getByRole('button', { name: 'Delete everything' }).click();
    await expect(page.getByRole('heading', { name: 'Your account is closed' })).toBeVisible();
    const none = { users: 0, items: 0, recommendations: 0, wearLogs: 0, photos: 0 };
    await expect.poll(left).toEqual(none);
    await page.goto('/app');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });
});
