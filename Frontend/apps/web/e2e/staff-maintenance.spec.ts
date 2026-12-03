// Feature 003 T036 (US3; D-2 to D-5): a staff member creates stops and sees them on the map, edits a timetable,
// changes an order that another line shares and sees it on both lines, then removes the test stops again.
// It runs against the local stack only: it creates two stops (left in `network_stop`, on no line, after the run)
// and one Sunday timetable version of line 3 outbound on a random future date (after the clean-up, the same trips
// as the version in effect, to the minute).
import { expect, test, type Page } from "@playwright/test";

const CORE = process.env.E2E_CORE_URL ?? "http://localhost:8080";
const EMAIL = process.env.E2E_STAFF_EMAIL;
const PASSWORD = process.env.E2E_STAFF_PASSWORD;

const LINE_3 = "Coimbra-B – República";
const LINE_2 = "Coimbra-B – Serpins";
const run = String(Date.now()).slice(-6);
const X = `E2E X ${run}`;
const Y = `E2E Y ${run}`;

test.skip(!EMAIL || !PASSWORD, "E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD are needed for the staff journey");

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL!);
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function openDirection(page: Page, line: string, direction: string) {
  await page.goto("/staff/network");
  await page.getByLabel("Line", { exact: true }).selectOption({ label: line });
  await page.getByLabel("Direction").selectOption({ label: direction });
}

async function stopNames(lineId: string, directionId: string): Promise<string[]> {
  const response = await fetch(`${CORE}/api/v2/lines/${lineId}/stops?directionId=${directionId}`);
  return ((await response.json()).stops as { name: string }[]).map((stop) => stop.name);
}

/** The home map's marker for a stop; the markers can be chosen once the drawing has settled in its frame. */
async function mapMarkers(page: Page, name: string) {
  await page.goto("/");
  await page.locator(".network-map__frame").scrollIntoViewIfNeeded();
  await expect(page.locator(".network-map__frame.is-ready")).toBeVisible();
  return page.getByRole("list", { name: "Stops" }).getByRole("button", { name, exact: true });
}

/** Removes every "E2E …" stop from the directions this journey edits, through core, even after a failed run. */
async function removeTestStops() {
  const login = await fetch(`${CORE}/api/v1/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const token = (await login.json()).accessToken as string;
  for (const [lineId, directionId] of [["line-3", "outbound"], ["line-2", "outbound"]]) {
    const stops = (await (await fetch(`${CORE}/api/v2/lines/${lineId}/stops?directionId=${directionId}`)).json()).stops as { stopId: string; name: string }[];
    if (!stops.some((stop) => stop.name.startsWith("E2E "))) continue;
    const response = await fetch(`${CORE}/api/v2/staff/lines/${lineId}/directions/${directionId}/stops`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ stops: stops.filter((stop) => !stop.name.startsWith("E2E ")).map((stop) => ({ stopId: stop.stopId })) }),
    });
    expect(response.status).toBe(200);
  }
}

test.beforeAll(removeTestStops);
test.afterAll(removeTestStops);

async function reviewAndSave(page: Page) {
  await page.getByRole("button", { name: "Review changes" }).click();
  const review = page.getByRole("region", { name: "Changes before saving" });
  await expect(review).toBeVisible();
  return review;
}

test("staff create stops, edit a timetable and change a shared order, and the map and lines follow", async ({ page }) => {
  await signIn(page);

  // 1. Two new stops on line 3 outbound, after Coimbra-B (D-4). Only line 3 changes.
  await openDirection(page, LINE_3, "Coimbra-B → República");
  for (const [name, position] of [[X, "2"], [Y, "3"]]) {
    await page.getByLabel("Stop", { exact: true }).selectOption({ label: "New stop…" });
    await page.getByLabel("Name of the new stop").fill(name);
    await page.getByLabel("Position (empty: at the end)").fill(position);
    await page.getByRole("button", { name: "Add to the list" }).click();
  }
  let review = await reviewAndSave(page);
  await expect(review.getByText(`${LINE_3} · Coimbra-B → República`)).toBeVisible();
  await expect(review.getByText(/Also changes/)).toHaveCount(0);
  await review.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stop sequence saved" })).toBeVisible();
  expect((await stopNames("line-3", "outbound")).slice(0, 4)).toEqual(["Coimbra-B", X, Y, "Casa do Sal"]);

  // The home map shows the new stop with its name (D-3, D-4).
  await expect(await mapMarkers(page, X)).toHaveCount(1);

  // 2. The same stops on line 2 outbound, at the same place: one shared marker each (MERGE).
  await openDirection(page, LINE_2, "Coimbra-B → Serpins");
  for (const [name, position] of [[X, "2"], [Y, "3"]]) {
    await page.getByLabel("Stop", { exact: true }).selectOption({ label: name });
    await page.getByLabel("Position (empty: at the end)").fill(position);
    await page.getByRole("button", { name: "Add to the list" }).click();
  }
  review = await reviewAndSave(page);
  await review.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stop sequence saved" })).toBeVisible();
  const shared = await mapMarkers(page, X);
  await expect(shared).toHaveCount(1);
  await shared.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("list", { name: "Lines serving this stop" })).toContainText(LINE_2);
  await expect(page.getByRole("list", { name: "Lines serving this stop" })).toContainText(LINE_3);

  // 3. A timetable with times at the new stops (D-1, D-2): Sundays, line 3 outbound, from a future date.
  await page.goto("/staff/timetables");
  await page.getByLabel("Line", { exact: true }).selectOption({ label: LINE_3 });
  await page.getByLabel("Direction").selectOption({ label: "Coimbra-B → República" });
  await page.getByLabel("Service day").selectOption({ label: "Sundays and holidays" });
  const tomorrow = await page.getByLabel("Applies from").inputValue();
  const date = new Date(`${tomorrow}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 30 + (Number(run) % 2000));
  await page.getByLabel("Applies from").fill(date.toISOString().slice(0, 10));
  const first = await page.getByLabel("Trip 1, Coimbra-B", { exact: true }).inputValue();
  const next = await page.getByLabel("Trip 1, Casa do Sal", { exact: true }).inputValue();
  expect(first < next).toBe(true);
  await page.getByLabel(`Trip 1, ${X}`).fill(first);
  await page.getByLabel(`Trip 1, ${Y}`).fill(next);
  // A wrong value is flagged in its cell and blocks the preview.
  await page.getByLabel(`Trip 1, ${Y}`).fill("25:00");
  await expect(page.getByLabel(`Trip 1, ${Y}`)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("button", { name: "Preview changes" })).toBeDisabled();
  await page.getByLabel(`Trip 1, ${Y}`).fill(next);
  await page.getByRole("button", { name: "Preview changes" }).click();
  const preview = page.getByRole("region", { name: "Changes before saving" });
  await expect(preview).toContainText(`${X} (none) → ${first}`);
  await preview.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Timetable saved" })).toBeVisible();

  // 4. Swap the two stops on line 3 (D-5): line 2 runs them too, so it changes; the new trip needs a new time.
  await openDirection(page, LINE_3, "Coimbra-B → República");
  await page.getByRole("button", { name: `Move ${Y} up` }).click();
  review = await reviewAndSave(page);
  await expect(review.getByText(`${LINE_2} · Coimbra-B → Serpins`)).toBeVisible();
  await expect(review.getByText(/Also changes/)).toHaveCount(1);
  await expect(review.getByText("1 trip needs new times", { exact: false })).toBeVisible();
  await expect(review.getByRole("button", { name: "Confirm and save" })).toBeDisabled();
  const flagged = review.getByLabel(new RegExp(`^Trip leaving .*, ${X}$`));
  await expect(flagged).toHaveAttribute("aria-invalid", "true");
  await flagged.fill(next);
  await review.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Also changed: ${LINE_2}` })).toBeVisible();

  expect((await stopNames("line-3", "outbound")).slice(0, 3)).toEqual(["Coimbra-B", Y, X]);
  expect((await stopNames("line-2", "outbound")).slice(0, 3)).toEqual(["Coimbra-B", Y, X]);
  await page.goto("/lines/line-2/stops?directionId=outbound");
  const listed = await page.locator("main").innerText();
  expect(listed.indexOf(Y)).toBeGreaterThan(-1);
  expect(listed.indexOf(Y)).toBeLessThan(listed.indexOf(X));
  await expect(await mapMarkers(page, Y)).toHaveCount(1);

  // 5. Clean up: removing both from line 3 removes them from line 2 too (removal in a shared stretch, D-5).
  await openDirection(page, LINE_3, "Coimbra-B → República");
  await page.getByRole("button", { name: `Remove ${X}` }).click();
  await page.getByRole("button", { name: `Remove ${Y}` }).click();
  review = await reviewAndSave(page);
  await expect(review.getByText(`${LINE_2} · Coimbra-B → Serpins`)).toBeVisible();
  await review.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stop sequence saved" })).toBeVisible();
  expect(await stopNames("line-3", "outbound")).not.toContain(X);
  expect(await stopNames("line-2", "outbound")).not.toContain(Y);
});
