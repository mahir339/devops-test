import { expect, test } from '@playwright/test';
import { createProduct, productRow, signIn } from '../../support/app';
import { admin, runId } from '../../support/env';

test('admin creates, edits and deletes a product', async ({ page }) => {
  const name = `E2E Lamp ${runId()}`;
  await signIn(page, admin());

  await createProduct(page, { name, category: 'E2E', price: '19.99' });
  await expect(productRow(page, name).getByTestId('product-price')).toHaveText('$19.99');

  await productRow(page, name).getByTestId('product-edit').click();
  await expect(page.getByTestId('product-name-input')).toHaveValue(name);
  await page.getByTestId('product-price-input').fill('24.50');
  await page.getByTestId('product-save').click();
  await expect(page).toHaveURL(/\/products$/);
  await expect(productRow(page, name).getByTestId('product-price')).toHaveText('$24.50');

  await productRow(page, name).getByTestId('product-delete').click();
  await expect(page.getByTestId('confirm-dialog')).toContainText(name);
  await page.getByTestId('confirm-dialog-confirm').click();
  await expect(productRow(page, name)).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('product-row').first()).toBeVisible();
  await expect(productRow(page, name)).toHaveCount(0);
});
