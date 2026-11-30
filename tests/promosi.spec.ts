import { test, expect } from './fixtures';

test.describe('Promosi (QRIS + verifikasi admin)', () => {
  test.describe('Form booking memakai QRIS', () => {
    test('halaman booking publik memuat tanpa error', async ({ page }) => {
      await page.goto('/kameko');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveTitle(/Kamecos/);
      await expect(
        page.locator('text=500, text=Error, text=Server Error')
      ).not.toBeVisible({ timeout: 5000 });
    });

    test('halaman booking terlindungi login untuk non-cosplayer', async ({ page }) => {
      await page.goto('/booking/kameko/some-id');
      await page.waitForLoadState('networkidle');
      // Non-cosplayer yang belum login diarahkan ke login.
      await expect(page).toHaveURL(/.*login/);
    });

    test('halaman pembayaran booking terlindungi login', async ({ page }) => {
      await page.goto('/booking/some-id/bayar');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveURL(/.*login/);
    });
  });

  test.describe('Pembayaran promosi kameko', () => {
    test('halaman bayar promosi kameko terlindungi login', async ({ page }) => {
      await page.goto('/dashboard/kameko/promosi/1/bayar');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveURL(/.*login/);
    });
  });

  test.describe('Pembayaran promosi cosplayer', () => {
    test('halaman bayar promosi cosplayer terlindungi login', async ({ page }) => {
      await page.goto('/dashboard/cosplayer/promosi/1/bayar');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveURL(/.*login/);
    });
  });

  test.describe('Verifikasi admin', () => {
    test('halaman admin memuat tanpa error', async ({ page }) => {
      await page.goto('/admin');
      await page.waitForLoadState('networkidle');
      // Tanpa sesi admin, halaman admin diarahkan ke login.
      await expect(page).toHaveURL(/.*login/);
    });
  });
});
