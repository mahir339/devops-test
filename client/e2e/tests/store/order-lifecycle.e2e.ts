import { Page, expect, test } from '@playwright/test';
import { createProduct, setStock, signIn, stockOf } from '../../support/app';
import { ADMIN_URL, admin, runId, staff } from '../../support/env';

// Notifications are created asynchronously (order-service -> broker -> notification-worker).
const NOTIFICATION_TIMEOUT = 20_000;

async function expectNotification(adminPage: Page, type: string, orderId: number): Promise<void> {
  await adminPage.goto('/notifications');
  const row = adminPage.locator(`[data-testid="notification-row"][data-type="${type}"][data-order-id="${orderId}"]`);
  await expect(async () => {
    await adminPage.getByTestId('refresh').click();
    await expect(row).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: NOTIFICATION_TIMEOUT, intervals: [1_000, 2_000] });
}

test('order lifecycle: place, notify, cancel, restore stock, notify', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const id = runId();
  const productName = `E2E Widget ${id}`;
  const email = `e2e.${id}@example.com`;

  // The admin portal runs in its own browser context (different origin, own session).
  const adminContext = await browser.newContext({ baseURL: ADMIN_URL });
  const adminPage = await adminContext.newPage();

  try {
    const productId = await test.step('admin creates a product with 5 in stock', async () => {
      await signIn(adminPage, admin());
      const created = await createProduct(adminPage, { name: productName, category: 'E2E', price: '12.50' });
      await setStock(adminPage, created, 5);
      return created;
    });

    const customerId = await test.step('staff creates a customer', async () => {
      await signIn(page, staff());
      await page.goto('/customers/new');
      await page.getByTestId('customer-first-name').fill('E2E');
      await page.getByTestId('customer-last-name').fill(`Customer ${id}`);
      await page.getByTestId('customer-email').fill(email);
      await page.getByTestId('customer-city').fill('Testville');
      await page.getByTestId('customer-save').click();
      const row = page.getByTestId('customer-row').filter({ hasText: email });
      await expect(row).toBeVisible();
      return Number(await row.getAttribute('data-customer-id'));
    });

    const orderId = await test.step('staff places an order for 2 units', async () => {
      await page.goto('/orders/new');
      await page.getByTestId('order-customer').selectOption(String(customerId));
      await page.getByTestId('order-product').selectOption(String(productId));
      await page.getByTestId('order-quantity').fill('2');
      await page.getByTestId('order-add-item').click();
      await expect(page.getByTestId('cart-total')).toHaveText('$25.00');
      await page.getByTestId('order-place').click();

      await expect(page).toHaveURL(/\/orders\/\d+\?placed=1$/);
      const detail = page.getByTestId('order-detail');
      await expect(detail.getByTestId('order-status')).toHaveText('Confirmed');
      await expect(page.getByTestId('order-total')).toHaveText('$25.00');
      return Number(await detail.getAttribute('data-order-id'));
    });

    await test.step('stock was reserved', async () => {
      expect(await stockOf(adminPage, productId)).toBe('3');
    });

    await test.step('the confirmation notification arrives (async)', async () => {
      await expectNotification(adminPage, 'OrderConfirmed', orderId);
    });

    await test.step('admin cancels the order after confirming', async () => {
      await adminPage.goto('/orders');
      const row = adminPage.locator(`[data-testid="order-row"][data-order-id="${orderId}"]`);
      await row.getByTestId('order-cancel').click();
      await expect(adminPage.getByTestId('confirm-dialog')).toContainText(`#${orderId}`);
      await adminPage.getByTestId('confirm-dialog-confirm').click();
      await expect(row.getByTestId('order-status')).toHaveText('Cancelled');
      await expect(row.getByTestId('order-cancel')).toHaveCount(0);
    });

    await test.step('stock is restored (async: inventory consumes the OrderCancelled event)', async () => {
      await expect
        .poll(() => stockOf(adminPage, productId), { timeout: NOTIFICATION_TIMEOUT, intervals: [1_000, 2_000] })
        .toBe('5');
    });

    await test.step('the cancellation notification arrives (async)', async () => {
      await expectNotification(adminPage, 'OrderCancelled', orderId);
    });

    await test.step('staff see the order as cancelled', async () => {
      await page.goto(`/orders/${orderId}`);
      await expect(page.getByTestId('order-detail').getByTestId('order-status')).toHaveText('Cancelled');
      await expect(page.getByTestId('order-cancelled-at')).toBeVisible();
    });
  } finally {
    await adminContext.close();
  }
});
