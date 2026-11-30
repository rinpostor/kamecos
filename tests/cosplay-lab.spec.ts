import { test, expect } from './fixtures';

test.describe('Cosplay Lab', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/cosplay-lab');
    await page.waitForLoadState('networkidle');
  });

  test('should load cosplay lab page without error', async ({ page }) => {
    await expect(page).toHaveTitle(/Kamecos/);
    await expect(page.locator('text=500, text=Error, text=Server Error')).not.toBeVisible({ timeout: 5000 });
  });
});