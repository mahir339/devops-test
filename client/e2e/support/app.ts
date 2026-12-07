import { Page, expect } from '@playwright/test';
import { Credentials } from './env';

/** Signs in through the login page and waits for the navbar to show the user. */
export async function signIn(page: Page, credentials: Credentials, path = '/login'): Promise<void> {
  await page.goto(path);
  await page.getByTestId('login-email').fill(credentials.email);
  await page.getByTestId('login-password').fill(credentials.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('nav-user')).toBeVisible();
}

/** Admin portal: creates a product and returns its id. */
export async function createProduct(
  page: Page,
  product: { name: string; category: string; price: string; description?: string },
): Promise<number> {
  await page.goto('/products/new');
  await page.getByTestId('product-name-input').fill(product.name);
  await page.getByTestId('product-category-input').fill(product.category);
  await page.getByTestId('product-price-input').fill(product.price);
  await page.getByTestId('product-description-input').fill(product.description ?? 'Created by E2E tests');
  await page.getByTestId('product-save').click();
  await expect(page).toHaveURL(/\/products$/);
  const row = productRow(page, product.name);
  await expect(row).toBeVisible();
  return Number(await row.getAttribute('data-product-id'));
}

export function productRow(page: Page, name: string) {
  return page.locator(`[data-testid="product-row"][data-product-name="${name}"]`);
}

/** Admin portal: sets the stock of a product on the inventory page. */
export async function setStock(page: Page, productId: number, quantity: number): Promise<void> {
  await page.goto('/inventory');
  const row = page.locator(`[data-testid="stock-row"][data-product-id="${productId}"]`);
  await row.getByTestId('stock-input').fill(String(quantity));
  await row.getByTestId('stock-save').click();
  await expect(row.getByTestId('stock-quantity')).toHaveText(String(quantity));
}

/** Admin portal: reads the stock of a product from the inventory page. */
export async function stockOf(page: Page, productId: number): Promise<string> {
  await page.goto('/inventory');
  const quantity = page.locator(`[data-testid="stock-row"][data-product-id="${productId}"] [data-testid="stock-quantity"]`);
  await expect(quantity).toBeVisible();
  return (await quantity.textContent())?.trim() ?? '';
}
