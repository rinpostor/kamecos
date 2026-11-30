import { test, expect } from './fixtures';

test.describe('Discovery Pages', () => {
  test.describe('Kameko Explorer', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/kameko');
      await page.waitForLoadState('networkidle');
    });

    test('should load kameko explorer page without error', async ({ page }) => {
      await expect(page).toHaveTitle(/Kamecos/);
      await expect(page.locator('text=500, text=Error, text=Server Error')).not.toBeVisible({ timeout: 5000 });
    });

    test('should have search functionality', async ({ page }) => {
      const search = page.locator('input[placeholder*="cari" i], input[placeholder*="search" i], input[name="search"]');
      await expect(search.first()).toBeVisible({ timeout: 5000 });
    });

    test('should have filter by city', async ({ page }) => {
      const cityFilter = page.locator('select[name*="city"], select[name*="kota"], button:has-text("Kota")');
      await expect(cityFilter.first()).toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('Cosplayer Explorer', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/cosplayer');
      await page.waitForLoadState('networkidle');
    });

    test('should load cosplayer explorer page without error', async ({ page }) => {
      await expect(page).toHaveTitle(/Kamecos/);
      await expect(page.locator('text=500, text=Error, text=Server Error')).not.toBeVisible({ timeout: 5000 });
    });

    test('should have search functionality', async ({ page }) => {
      const search = page.locator('input[placeholder*="cari" i], input[placeholder*="search" i], input[name="search"]');
      await expect(search.first()).toBeVisible({ timeout: 5000 });
    });

    test('should have filter by city', async ({ page }) => {
      const cityFilter = page.locator('select[name*="city"], select[name*="kota"], button:has-text("Kota")');
      await expect(cityFilter.first()).toBeVisible({ timeout: 5000 });
    });
  });
});