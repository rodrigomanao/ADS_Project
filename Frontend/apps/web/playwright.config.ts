import { defineConfig } from "@playwright/test";

/**
 * End-to-end journeys of feature 003 (T016, T036), run against the local stack (`make up`): the web through the
 * gateway and `core` directly. They use the installed Google Chrome (`channel: "chrome"`), so no browser download
 * is needed. The staff journey reads the local staff account from E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD
 * (`npm run e2e` takes them from `.local/staff-seed`); it is skipped without them.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:8000",
    channel: "chrome",
    headless: true,
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
  },
});
