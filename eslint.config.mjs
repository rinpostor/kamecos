import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Artefak lokal (worktree agen, laporan Playwright) + skrip helper sekali pakai.
    // Selaras dengan .gitignore: bukan kode aplikasi, tidak ikut repo.
    ".cindy-worktrees/**",
    "playwright-report/**",
    "test-results/**",
    "tmp/**",
    "scripts/**",
    "check-*.js",
    "check-*.mjs",
    "create-test-*.js",
    "signup-test-users*.js",
    "test-accounts.js",
    "test-admin-create.mjs",
    "test-email.mjs",
    "test-server-actions.mjs",
    "test-signup.js",
    "test-signup.mjs",
    "test-simple.js",
    "test-dashboard*.mjs",
    "debug-signup*.js",
    "poll-ready.mjs",
    "verify-service-role.mjs",
    "admin-update-password.mjs",
    "login-existing.mjs",
    "reset-password.mjs",
  ]),
]);

export default eslintConfig;
