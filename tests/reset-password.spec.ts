import { test, expect } from './fixtures';

test.describe('Reset Password', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/lupa-password');
    await page.waitForLoadState('networkidle');
  });

  test('should load forgot password page without error', async ({ page }) => {
    await expect(page).toHaveTitle(/Kamecos/);
    await expect(page.locator('text=500, text=Error, text=Server Error')).not.toBeVisible({ timeout: 5000 });
  });

  test.describe('Reset Password Page (with token)', () => {
    test('should load reset password page without error', async ({ page }) => {
      await page.goto('/reset-password?token=invalid-token');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveTitle(/Kamecos/);
      await expect(page.locator('text=500, text=Error, text=Server Error')).not.toBeVisible({ timeout: 5000 });
    });
  });
});