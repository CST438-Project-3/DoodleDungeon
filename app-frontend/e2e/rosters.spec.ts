import { expect, test, type Page } from '@playwright/test';

const sessionKey = 'doodledungeon.session';

async function openAsSignedInUser(page: Page) {
  // The authentication provider is outside this slice, so the browser test starts with the
  // same saved session shape that App.tsx restores after a real OAuth login.
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))
    .toString('base64url');
  const token = `header.${payload}.signature`;

  await page.addInitScript(({ key, savedSession }) => {
    window.localStorage.setItem(key, savedSession);
  }, {
    key: sessionKey,
    savedSession: JSON.stringify({
      provider: 'Google',
      auth: { token, user: { id: 'user-1', display_name: 'Roster Tester' } },
    }),
  });

  // Keep this test focused on browser behavior. Spring integration tests cover the API;
  // Playwright supplies deterministic responses for session validation and guardian loading.
  await page.route('**/api/users/me', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ id: 'user-1', displayName: 'Roster Tester' }),
  }));
  await page.route('**/api/guardians', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: '[]',
  }));
  await page.route('**/api/admin/users/access', route => route.fulfill({ status: 403 }));
  await page.route('**/api/user/rosters', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: '[]',
  }));

  await page.goto('/');
  await expect(page.getByText('Welcome, Roster Tester!')).toBeVisible();
}

test.describe('roster navigation', () => {
  test('does not expose roster navigation before sign-in', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'DoodleDungeon' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Login with GitHub' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Rosters' })).toHaveCount(0);
  });

  test('opens the roster screen from authenticated navigation and returns home', async ({ page }) => {
    await openAsSignedInUser(page);

    await page.getByRole('tab', { name: 'Rosters' }).click();
    await expect(page.getByRole('heading', { name: 'My rosters' })).toBeVisible();
    await expect(page.getByText('No attacking teams yet')).toBeVisible();

    await page.getByRole('button', { name: 'DoodleDungeon home' }).click();
    await expect(page.getByText('Welcome, Roster Tester!')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Rosters' })).toBeVisible();
  });

  test('removes authenticated navigation after logout', async ({ page }) => {
    await openAsSignedInUser(page);
    await page.getByRole('button', { name: 'Roster Tester account menu' }).hover();
    await page.getByRole('button', { name: 'Log out' }).click();

    await expect(page.getByRole('button', { name: 'Login with GitHub' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Rosters' })).toHaveCount(0);
  });
});
