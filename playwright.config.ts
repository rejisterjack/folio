import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  workers: 1,
  retries: 0,
  timeout: 60000,
  expect: { timeout: 8000 },
  reporter: "list",
  use: { actionTimeout: 10000, baseURL: process.env.FOLIO_BASE_URL, browserName: "chromium", trace: "off" },
});
