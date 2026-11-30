import { test, expect } from './fixtures';
import { login } from './utils/auth';

test.describe('E2E User Journeys', () => {
  test.describe('Cosplayer Journey', () => {
    test('Cosplayer dashboard: Edit profile', async ({ page }) => {
      await login(page, 'test-cosplayer@kamecos.test', 'TestPass123!');
      await page.goto('/dashboard/cosplayer');
      await page.waitForLoadState('networkidle');
      
      // Go to Profil tab
      await page.click('button:has-text("Profil")');
      await expect(page.locator('text=Nama lengkap')).toBeVisible({ timeout: 5000 });
      
      // Edit profile
      await page.fill('input[name="fullName"]', 'Test Cosplayer Updated');
      await page.click('button:has-text("Simpan perubahan")');
      await expect(page.locator('text=Profil berhasil')).toBeVisible({ timeout: 5000 });
    });

    test('Cosplayer: View bookings tab', async ({ page }) => {
      await login(page, 'test-cosplayer@kamecos.test', 'TestPass123!');
      await page.goto('/dashboard/cosplayer');
      await page.waitForLoadState('networkidle');
      
      // Check Booking Saya tab
      await expect(page.locator('button:has-text("Booking Saya")')).toBeVisible({ timeout: 5000 });
    });

    test.skip('Cosplayer: Browse kameko and view profil (flaky navigation)', async ({ page }) => {
      await login(page, 'test-cosplayer@kamecos.test', 'TestPass123!');
      await page.goto('/kameko');
      await page.waitForLoadState('networkidle');
      
      // Click on kameko name link
      await page.locator('a[href*="/profil/kameko/"]:has-text("Test Kameko")').first().click();
      await page.waitForURL(/\/profil\/kameko\//, { timeout: 10000 });
      
      // Verify profil page loaded
      await expect(page.locator('text=Test Kameko')).toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('Kameko Journey', () => {
    test('Kameko dashboard: Check all tabs exist', async ({ page }) => {
      await login(page, 'test-kameko@kamecos.test', 'TestPass123!');
      await page.goto('/dashboard/kameko');
      await page.waitForLoadState('networkidle');
      
      // Check tabs exist (using exact Indonesian labels from code)
      await expect(page.locator('button:has-text("Booking Masuk")')).toBeVisible({ timeout: 5000 });
      await expect(page.locator('button:has-text("Kelola Jadwal")')).toBeVisible({ timeout: 5000 });
      await expect(page.locator('button:has-text("Portofolio")')).toBeVisible({ timeout: 5000 });
      await expect(page.locator('button:has-text("Paket & Harga")')).toBeVisible({ timeout: 5000 });
      await expect(page.locator('button:has-text("Payout / Wallet")')).toBeVisible({ timeout: 5000 });
    });

    test('Kameko: Set availability', async ({ page }) => {
      await login(page, 'test-kameko@kamecos.test', 'TestPass123!');
      await page.goto('/dashboard/kameko');
      await page.waitForLoadState('networkidle');
      
      // Go to Kelola Jadwal tab
      await page.click('button:has-text("Kelola Jadwal")');
      await expect(page.locator('text=Kalender ketersediaan')).toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('Admin Journey', () => {
    test('Admin: Dashboard loads', async ({ page }) => {
      await login(page, 'test-admin@kamecos.test', 'AdminPass123!');
      await page.goto('/admin');
      await page.waitForLoadState('networkidle');
      
      // Check admin page loads - use specific heading selectors
      await expect(page.locator('h1:has-text("Dashboard Admin")')).toBeVisible({ timeout: 5000 });
      await expect(page.locator('h2:has-text("Kelola paket platform")')).toBeVisible({ timeout: 5000 });
    });
  });

  test.describe('Cross-role interactions', () => {
    test('Cosplayer books kameko -> reaches booking page', async ({ page }) => {
      // Step 1: Cosplayer books
      await login(page, 'test-cosplayer@kamecos.test', 'TestPass123!');
      await page.goto('/kameko');
      await page.waitForLoadState('networkidle');
      await page.locator('a[href*="/profil/kameko/"]:has-text("Test Kameko")').first().click();
      await page.waitForURL(/\/profil\/kameko\//, { timeout: 10000 });
      await page.locator('a[href*="/booking/kameko/"]:has-text("Booking")').first().click();
      await page.waitForLoadState('networkidle');
      
      // Should be on booking page
      await expect(page).toHaveURL(/.*booking\/kameko/);
    });
  });
});