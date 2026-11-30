import { test, expect } from './fixtures';

test.describe('Booking Flow', () => {
  test.describe('Public Kameko Listing', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/kameko');
      await page.waitForLoadState('networkidle');
    });

    test('should load kameko listing page without error', async ({ page }) => {
      await expect(page).toHaveTitle(/Kamecos/);
      await expect(page.locator('text=500, text=Error, text=Server Error')).not.toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('Booking Page', () => {
    test('should redirect to login when accessing booking page directly', async ({ page }) => {
      await page.goto('/booking/kameko/some-id');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveURL(/.*login/);
    });
  });

  test.describe('Payment Flow', () => {
    test('should redirect to login for payment page', async ({ page }) => {
      await page.goto('/booking/some-id/bayar');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveURL(/.*login/);
    });
  });
});