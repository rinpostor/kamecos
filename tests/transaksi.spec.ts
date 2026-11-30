import { test, expect } from './fixtures';

test.describe('Transaksi / Riwayat Transaksi', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/transaksi');
    await page.waitForLoadState('networkidle');
  });

  test('should redirect to login when not authenticated', async ({ page }) => {
    await expect(page).toHaveURL(/.*login/);
  });
});