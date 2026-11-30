import { type Page } from '@playwright/test';

export async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.waitForLoadState('networkidle');
  
  // Wait for form to be ready
  await page.waitForSelector('input#email', { timeout: 10000 });
  
  await page.fill('input#email', email);
  await page.fill('input#password', password);
  await page.click('button[type="submit"]:has-text("Masuk")');
  
  // Wait for redirect - check for either dashboard or error message
  try {
    await page.waitForURL(/\/dashboard/, { timeout: 15000 });
  } catch (e) {
    // Check if there's an error message
    const error = await page.locator('text=Email atau kata sandi salah, text=Invalid login credentials').first();
    if (await error.isVisible({ timeout: 2000 })) {
      throw new Error('Login failed: Invalid credentials');
    }
    throw e;
  }
}

export async function register(page: Page, userData: {
  email: string;
  password: string;
  fullName: string;
  role: 'cosplayer' | 'kameko';
}) {
  await page.goto('/daftar');
  await page.waitForLoadState('networkidle');
  
  await page.fill('input[name="email"], input[type="email"]', userData.email);
  await page.fill('input[name="password"], input[type="password"]', userData.password);
  await page.fill('input[name="fullName"], input[name="name"]', userData.fullName);
  
  // Select role
  if (userData.role === 'cosplayer') {
    await page.click('button:has-text("Cosplayer"), input[value="cosplayer"], label:has-text("Cosplayer")');
  } else {
    await page.click('button:has-text("Kameko"), input[value="kameko"], label:has-text("Kameko")');
  }
  
  await page.click('button[type="submit"], button:has-text("Daftar"), button:has-text("Register")');
  await page.waitForURL(/\/(dashboard|\/)/, { timeout: 15000 });
}

export async function logout(page: Page) {
  // Click user menu and logout
  await page.click('button[aria-label*="user" i], button:has-text("Profil"), button:has-text("Akun")');
  await page.click('a:has-text("Keluar"), button:has-text("Logout"), a:has-text("Logout")');
  await page.waitForURL(/\/(login|\/)/, { timeout: 10000 });
}

export async function createTestUser(role: 'cosplayer' | 'kameko') {
  // This would use Supabase Admin API to create a test user
  // For now, return mock data
  return {
    email: `test-${role}-${Date.now()}@kamecos.test`,
    password: 'TestPass123!',
    fullName: `Test ${role.charAt(0).toUpperCase() + role.slice(1)}`,
    role,
  };
}