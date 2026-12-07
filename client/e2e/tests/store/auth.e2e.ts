import { expect, test } from '@playwright/test';
import { signIn } from '../../support/app';
import { staff } from '../../support/env';

test.describe('store sign-in', () => {
  test('anonymous users are redirected to the login page with a returnUrl', async ({ page }) => {
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Forders$/);
    await expect(page.getByTestId('login-notice')).toContainText('Please sign in to continue');
  });

  test('the product browse page is public', async ({ page }) => {
    await page.goto('/products');
    await expect(page.getByTestId('products-anonymous-hint')).toBeVisible();
    await expect(page.getByTestId('nav-sign-in')).toBeVisible();
  });

  test('staff can sign in, are returned to the requested page, and can sign out', async ({ page }) => {
    await page.goto('/customers');
    await expect(page).toHaveURL(/\/login/);
    await page.getByTestId('login-email').fill(staff().email);
    await page.getByTestId('login-password').fill(staff().password);
    await page.getByTestId('login-submit').click();

    await expect(page).toHaveURL(/\/customers$/);
    await expect(page.getByTestId('nav-user')).toBeVisible();

    await page.getByTestId('nav-sign-out').click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByTestId('nav-user')).toHaveCount(0);

    // The session is gone: protected pages redirect again.
    await page.goto('/orders');
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
  });

  test('wrong credentials show an error', async ({ page }) => {
    await page.goto('/login');
    await page.getByTestId('login-email').fill(staff().email);
    await page.getByTestId('login-password').fill(`${staff().password}-wrong`);
    await page.getByTestId('login-submit').click();
    await expect(page.getByTestId('login-error')).toContainText(/Invalid email or password|Too many requests/);
  });

  test('signed-in staff see the platform status overview', async ({ page }) => {
    await signIn(page, staff());
    await expect(page.getByTestId('service-api-gateway')).toBeVisible();
  });
});
