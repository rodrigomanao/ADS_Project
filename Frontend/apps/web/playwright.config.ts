import { defineConfig } from "@playwright/test";

// The installed Google Chrome by default; E2E_CHANNEL="" uses Playwright's own Chromium (the Docker image of the
// deployment smoke test, 010 O-01).
const channel = process.env.E2E_CHANNEL ?? "chrome";

/**
 * End-to-end journeys of features 003 (T016, T036) and 012 (`e2e/passenger.spec.ts`), run against the local stack
 * (`make up`): the web through the gateway and `core` directly. They use the installed Google Chrome
 * (`channel: "chrome"`), so no browser download is needed. The staff journeys read the local staff account from
 * E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD (`npm run e2e` takes them from `.local/staff-seed`); they are skipped without
 * them.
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
    ...(channel ? { channel } : {}),
    // The environments' certificates are self-signed (013): the deployment smoke test accepts them.
    ignoreHTTPSErrors: process.env.E2E_IGNORE_HTTPS_ERRORS === "1",
    headless: true,
    viewport: { width: 1440, height: 1000 },
    trace: "retain-on-failure",
  },
});
