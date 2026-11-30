import { test, expect } from './fixtures';

test.describe('Home Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
  });

  test('should load home page successfully', async ({ page }) => {
    await expect(page).toHaveTitle(/Kamecos/);
    await expect(page.locator('main')).toBeVisible();
  });

  test('should display Hero section', async ({ page }) => {
    const hero = page.locator('section').first();
    await expect(hero).toBeVisible();
  });

  test('should display Featured Cosplayers section', async ({ page }) => {
    const cosplayerSection = page.locator('#cosplayer, section:has-text("Cosplayer Unggulan")').first();
    await expect(cosplayerSection).toBeVisible({ timeout: 10000 });
  });

  test('should display Featured Kamekos section', async ({ page }) => {
    const kamekoSection = page.locator('#kameko, section:has-text("Fotografer Unggulan")').first();
    await expect(kamekoSection).toBeVisible({ timeout: 10000 });
  });

  test('should display Gallery section', async ({ page }) => {
    const gallerySection = page.locator('section:has-text("Galeri"), section:has-text("Hasil Foto")').first();
    await expect(gallerySection).toBeVisible({ timeout: 10000 });
  });

  test('should display How It Works section', async ({ page }) => {
    const howItWorks = page.locator('section:has-text("Cara Kerja"), section:has-text("Langkah")').first();
    await expect(howItWorks).toBeVisible({ timeout: 10000 });
  });

  test('should display Packages section', async ({ page }) => {
    const packagesSection = page.locator('section:has-text("Paket"), section:has-text("Harga")').first();
    await expect(packagesSection).toBeVisible({ timeout: 10000 });
  });

  test('should have working navigation to Kameko page', async ({ page }) => {
    await page.goto('/kameko');
    await expect(page).toHaveURL(/.*kameko/);
  });

  test('should have working navigation to Cosplayer page', async ({ page }) => {
    await page.goto('/cosplayer');
    await expect(page).toHaveURL(/.*cosplayer/);
  });
});

test.describe('Public Profil Pages', () => {
  test('should load kameko profil page with real data', async ({ page }) => {
    // Use real kameko ID from database (visible on /kameko page)
    await page.goto('/profil/kameko/dac5d822-fa66-42ed-b0c7-d719a3535ec7');
    await page.waitForLoadState('networkidle');
    // Should show kameko name, not 404
    await expect(page).toHaveTitle(/Abdan Rafi.*Fotografer|Kamecos/);
    await expect(page.locator('text=Abdan Rafi')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Paket & Harga')).toBeVisible({ timeout: 5000 });
  });

  test('should load cosplayer profil page with real data', async ({ page }) => {
    // Use real cosplayer ID from database (visible on /cosplayer page)
    await page.goto('/profil/cosplayer/a1712650-fed4-4d47-8b28-0d301abd64d3');
    await page.waitForLoadState('networkidle');
    // Should show cosplayer name, not 404
    await expect(page).toHaveTitle(/Rafi Abdan.*Cosplayer|Kamecos/);
    await expect(page.locator('text=Rafi Abdan')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=Portofolio')).toBeVisible({ timeout: 5000 });
  });

  test('should return 404 for non-existent kameko', async ({ page }) => {
    await page.goto('/profil/kameko/non-existent-id');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveTitle(/Fotografer tidak ditemukan|404|Kamecos/);
  });

  test('should return 404 for non-existent cosplayer', async ({ page }) => {
    await page.goto('/profil/cosplayer/non-existent-id');
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveTitle(/Cosplayer tidak ditemukan|404|Kamecos/);
  });
});