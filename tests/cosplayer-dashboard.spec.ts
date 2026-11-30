import { test, expect } from './fixtures';

test.describe('Cosplayer Dashboard', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard/cosplayer');
    await page.waitForLoadState('networkidle');
  });

  test('should redirect to login when not authenticated', async ({ page }) => {
    await expect(page).toHaveURL(/.*login/);
  });
});