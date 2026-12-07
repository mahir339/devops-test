import { expect, test } from '@playwright/test';
import { signIn } from '../../support/app';
import { admin, staff } from '../../support/env';

test.describe('admin portal access', () => {
  test('anonymous users are sent to the admin sign-in', async ({ page }) => {
    await page.goto('/users');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fusers$/);
  });

  test('a staff (non-admin) account is rejected with a clear message', async ({ page }) => {
    await page.goto('/login');
    await page.getByTestId('login-email').fill(staff().email);
    await page.getByTestId('login-password').fill(staff().password);
    await page.getByTestId('login-submit').click();

    await expect(page.getByTestId('login-error')).toContainText('Admin role required');
    await expect(page.getByTestId('nav-user')).toHaveCount(0);
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
  });

  test('admins see the dashboard and the user list', async ({ page }) => {
    await signIn(page, admin());
    await expect(page.getByTestId('status-summary')).toBeVisible();
    await page.getByTestId('nav-users').click();
    await expect(page.getByTestId('user-row').filter({ hasText: admin().email })).toBeVisible();
  });
});
