import { test as base, type Page } from '@playwright/test';
import type { User } from '@supabase/supabase-js';

// Test user fixtures - created in Supabase Auth
export const testUsers = {
  cosplayer: {
    email: 'test-cosplayer@kamecos.test',
    password: 'TestPass123!',
    fullName: 'Test Cosplayer',
    role: 'cosplayer',
    id: '04b2c7e0-9800-4cc2-9bb1-3f5a9830cd57',
  },
  kameko: {
    email: 'test-kameko@kamecos.test',
    password: 'TestPass123!',
    fullName: 'Test Kameko',
    role: 'kameko',
    id: '3ef6449e-3ffd-4e50-bf95-a67ac6febcf4',
  },
  admin: {
    email: 'test-admin@kamecos.test',
    password: 'AdminPass123!',
    fullName: 'Test Admin',
    role: 'admin',
    id: '132798ca-a1db-4545-891b-f62af83fcda3',
  },
};

type TestFixtures = {
  authenticatedPage: Page;
  user: typeof testUsers.cosplayer;
};

export const test = base.extend<TestFixtures>({
  authenticatedPage: async ({ page }, use) => {
    // This fixture would log in a user and return the authenticated page
    // For now, we'll just return the page - actual auth would be implemented
    // based on the app's auth mechanism (Supabase Auth)
    await use(page);
  },
  user: async ({}, use) => {
    await use(testUsers.cosplayer);
  },
});

export { expect } from '@playwright/test';