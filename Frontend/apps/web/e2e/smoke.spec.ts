// Feature 010 smoke test (O-01, T017): after each deployment to development, the deployed site answers through the
// gateway as a visitor sees it. It reads only, writes nothing and needs no account, so it can run on any
// environment. It names only data seeded by migrations (the line "República – Serpins", V3 and V5).
import { expect, test } from "@playwright/test";

const UNAVAILABLE = /temporarily unavailable/i;

test("the home page shows the network map with the lines from core", async ({ page }) => {
  const network = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/network");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "MetroIsJustABus" })).toBeVisible();
  const answer = await network;
  expect(answer.status()).toBe(200);
  const body = (await answer.json()) as { lines: { designation?: string; name?: string }[] };
  expect(JSON.stringify(body.lines)).toContain("República – Serpins");
  await expect(page.getByText(UNAVAILABLE)).toHaveCount(0);
});

test("the tickets page shows the tickets from ticketing", async ({ page }) => {
  await page.goto("/tickets");
  await expect(page.getByRole("heading", { level: 1, name: "Tickets" })).toBeVisible();
  await expect(page.getByText(UNAVAILABLE)).toHaveCount(0);
});

test("an address the site does not have answers 404 with the site's page", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "This stop is not on the map" })).toBeVisible();
});

test("the staff area sends a visitor who is not signed in to the sign-in page", async ({ page }) => {
  await page.goto("/staff");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
});
