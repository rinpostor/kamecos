import { test, expect } from './fixtures';

test.describe('Kameko Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard/kameko');
    await page.waitForLoadState('networkidle');
  });

  test('should redirect to login when not authenticated', async ({ page }) => {
    await expect(page).toHaveURL(/.*login/);
  });
});