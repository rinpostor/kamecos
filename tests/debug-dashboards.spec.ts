import { test, expect } from './fixtures';
import { login } from './utils/auth';

test.describe('Debug Kameko Dashboard', () => {
  test('Login and check Kelola Jadwal tab', async ({ page }) => {
    await login(page, 'test-kameko@kamecos.test', 'TestPass123!');
    await page.goto('/dashboard/kameko');
    await page.waitForLoadState('networkidle');
    
    await page.screenshot({ path: 'debug-kameko-dashboard.png', fullPage: true });
    
    const text = await page.locator('body').innerText();
    console.log('Page text:', text.substring(0, 1000));
    
    // Check all buttons with role=tab
    const tabs = await page.locator('button[role="tab"]').allTextContents();
    console.log('Tabs:', tabs);
  });
  
  test('Admin login check', async ({ page }) => {
    await login(page, 'test-admin@kamecos.test', 'AdminPass123!');
    await page.goto('/admin');
    await page.waitForLoadState('networkidle');
    
    await page.screenshot({ path: 'debug-admin.png', fullPage: true });
    
    const tabs = await page.locator('button[role="tab"]').allTextContents();
    console.log('Admin tabs:', tabs);
  });
});