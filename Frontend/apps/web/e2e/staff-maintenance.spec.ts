// Feature 003 T036 (US3; D-2, D-4, D-5) as the stop editor works since 2026-12-03 (@hramos08):
// - trial mode: stop changes are never saved; they are kept in this browser, where the editor and the home map
//   show them;
// - stops can only be added and removed, not moved or renamed.
// The journey writes nothing: it checks that the network in `core` is the same afterwards, and the timetable part
// stops at the preview (timetables are still saved, so it goes back to editing instead of confirming).
import { expect, test, type Page } from "@playwright/test";

const CORE = process.env.E2E_CORE_URL ?? "http://localhost:8080";
const EMAIL = process.env.E2E_STAFF_EMAIL;
const PASSWORD = process.env.E2E_STAFF_PASSWORD;

const LINE_3 = "Coimbra-B – República";
const LINE_2 = "Coimbra-B – Serpins";
const NEW_STOP = `E2E New ${String(Date.now()).slice(-6)}`;
/** The directions the journey touches; Açude is on the stretch that lines 2 and 3 share, in both directions. */
const DIRECTIONS = [
  ["line-3", "outbound"],
  ["line-3", "return"],
  ["line-2", "outbound"],
  ["line-2", "return"],
] as const;

test.skip(!EMAIL || !PASSWORD, "E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD are needed for the staff journey");

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL!);
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function choose(page: Page, line: string, direction: string) {
  await page.getByLabel("Line", { exact: true }).selectOption({ label: line });
  await page.getByLabel("Direction").selectOption({ label: direction });
}

/** The editor's list, in order. */
async function listed(page: Page): Promise<string[]> {
  return page.getByRole("list", { name: "Stops in travel order" }).locator(".maintenance__stop-name").allInnerTexts();
}

/** The home map's markers for a stop, once the drawing has settled in its frame. */
async function mapMarkers(page: Page, name: string) {
  await page.goto("/");
  await page.locator(".network-map__frame").scrollIntoViewIfNeeded();
  await expect(page.locator(".network-map__frame.is-ready")).toBeVisible();
  return page.getByRole("list", { name: "Stops" }).getByRole("button", { name, exact: true });
}

async function savedNetwork(): Promise<Record<string, string[]>> {
  const network: Record<string, string[]> = {};
  for (const [lineId, directionId] of DIRECTIONS) {
    const response = await fetch(`${CORE}/api/v2/lines/${lineId}/stops?directionId=${directionId}`);
    expect(response.status).toBe(200);
    network[`${lineId}|${directionId}`] = ((await response.json()).stops as { name: string }[]).map((stop) => stop.name);
  }
  return network;
}

test("staff try adding and removing stops on the page only; the saved network does not change", async ({ page }) => {
  const before = await savedNetwork();
  await signIn(page);
  await page.goto("/staff/network");
  await expect(page.getByText("Trial mode:")).toBeVisible();
  await choose(page, LINE_3, "Coimbra-B → República");
  const saved = await listed(page);
  expect(saved.slice(0, 4)).toEqual(["Coimbra-B", "Casa do Sal", "Açude", "Arnado"]);

  // Stops cannot be moved or renamed; each one can be removed.
  const list = page.getByRole("list", { name: "Stops in travel order" });
  await expect(list.getByRole("textbox")).toHaveCount(0);
  await expect(list.getByRole("button", { name: /^Move / })).toHaveCount(0);
  await expect(list.getByRole("button", { name: /^Remove / })).toHaveCount(saved.length);

  // 1. Add a new stop after Coimbra-B (D-4): only line 3 changes, and only on this page.
  await page.getByLabel("Stop", { exact: true }).selectOption({ label: "New stop…" });
  await page.getByLabel("Name of the new stop").fill(NEW_STOP);
  await page.getByLabel("Where to add it").selectOption({ label: "After Coimbra-B" });
  // The trip times follow from the minutes from the stop before and to the stop after.
  await page.getByLabel("Minutes from the stop before").fill("2");
  await page.getByLabel("Minutes to the stop after").fill("3");
  await page.getByRole("button", { name: "Add to the list" }).click();
  await page.getByRole("button", { name: "Review changes" }).click();
  let review = page.getByRole("region", { name: "Changes before saving" });
  await expect(review.getByText(`${LINE_3} · Coimbra-B → República`)).toBeVisible();
  await expect(review.getByText(/Also changes/)).toHaveCount(0);
  await expect(review.getByRole("button", { name: "Confirm and save" })).toHaveCount(0);
  await review.getByRole("button", { name: "Apply on this page" }).click();
  await expect(page.getByRole("status").filter({ hasText: "only on this page" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText(/The times of \d+ trips? were recalculated/);
  expect((await listed(page)).slice(0, 3)).toEqual(["Coimbra-B", NEW_STOP, "Casa do Sal"]);

  // The staff timetables page shows the trial times: the new stop 2 min after Coimbra-B, Casa do Sal 3 min later.
  const weekday = await (await fetch(`${CORE}/api/v2/lines/line-3/timetables?directionId=outbound&serviceDayType=WEEKDAY`)).json();
  const firstTrip = weekday.trips[0].stops as { name: string; scheduledTime: string }[];
  expect(firstTrip.slice(0, 2).map((stop) => stop.name)).toEqual(["Coimbra-B", "Casa do Sal"]);
  const later = (time: string, minutes: number) => {
    const total = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) + minutes;
    return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };
  await page.goto("/staff/timetables");
  await page.getByLabel("Line", { exact: true }).selectOption({ label: LINE_3 });
  await page.getByLabel("Direction").selectOption({ label: "Coimbra-B → República" });
  await expect(page.getByText("Trial timetable:")).toBeVisible();
  await expect(page.getByLabel(`Trip 1, ${NEW_STOP}`, { exact: true })).toHaveValue(later(firstTrip[0].scheduledTime, 2));
  await expect(page.getByLabel("Trip 1, Casa do Sal", { exact: true })).toHaveValue(later(firstTrip[0].scheduledTime, 5));
  // A trial timetable is applied in the browser, never saved.
  await page.getByRole("button", { name: "Add empty trip" }).click();
  await page.getByRole("button", { name: "Remove trip 1", exact: true }).click();
  await page.getByRole("button", { name: "Preview changes" }).click();
  const trialPreview = page.getByRole("region", { name: "Changes before saving" });
  await expect(trialPreview.getByRole("button", { name: "Confirm and save" })).toHaveCount(0);
  await trialPreview.getByRole("button", { name: "Apply on this page" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Timetable applied in this browser only" })).toBeVisible();

  // The home map on this browser draws the trial stop and says it is a trial; coming back, the editor still has it.
  await expect(await mapMarkers(page, NEW_STOP)).toHaveCount(1);
  await expect(page.getByText("This map shows your trial changes")).toBeVisible();
  // The timetables page on this browser lists the trial stop, says what changed and plans with the trial times.
  await page.goto("/timetables");
  const trialNote = page.getByRole("note", { name: "Trial changes" });
  await expect(trialNote).toContainText(`${LINE_3}: added ${NEW_STOP}.`);
  await expect(trialNote).toContainText("The trips use your trial times.");
  await page.locator(".trip__select--from").selectOption({ label: "Coimbra-B" });
  await page.locator(".trip__select--to").selectOption({ label: `${NEW_STOP} (trial stop)` });
  await page.getByRole("group", { name: "Service day" }).getByRole("button", { name: /^Weekdays/ }).click();
  const leaveAt = page.getByLabel("Leave at, 24-hour time");
  await leaveAt.fill("00:00");
  await leaveAt.press("Enter");
  const journey = page.locator(".journey").first();
  await expect(journey).toContainText("Direct");
  await expect(journey).toContainText("2 min");
  await page.goto("/staff/network");
  await choose(page, LINE_3, "Coimbra-B → República");
  expect((await listed(page)).slice(0, 3)).toEqual(["Coimbra-B", NEW_STOP, "Casa do Sal"]);

  // 2. Remove Açude, which line 2 runs between the same stops (D-5): the review lists line 2, and applying it
  // changes line 2 on this page too.
  await page.getByRole("button", { name: "Remove Açude" }).click();
  await page.getByRole("button", { name: "Review changes" }).click();
  review = page.getByRole("region", { name: "Changes before saving" });
  await expect(review.getByText(`${LINE_2} · Coimbra-B → Serpins`)).toBeVisible();
  await expect(review.getByText(/Also changes/).first()).toBeVisible();
  await review.getByRole("button", { name: "Apply on this page" }).click();
  await expect(page.getByRole("status").filter({ hasText: LINE_2 })).toBeVisible();
  expect((await listed(page)).slice(0, 4)).toEqual(["Coimbra-B", NEW_STOP, "Casa do Sal", "Arnado"]);
  await choose(page, LINE_2, "Coimbra-B → Serpins");
  expect((await listed(page)).slice(0, 3)).toEqual(["Coimbra-B", "Casa do Sal", "Arnado"]);

  // 3. Discarding brings back the saved network on the page.
  await page.getByRole("button", { name: "Discard trial changes" }).click();
  expect((await listed(page)).slice(0, 4)).toEqual(["Coimbra-B", "Casa do Sal", "Açude", "Arnado"]);

  // Nothing reached core or the line pages, and after discarding the map is the saved one again.
  expect(await savedNetwork()).toEqual(before);
  await expect(await mapMarkers(page, NEW_STOP)).toHaveCount(0);
  await expect(page.getByText("This map shows your trial changes")).toHaveCount(0);
  await page.goto("/lines/line-2/stops?directionId=outbound");
  await expect(page.locator("main")).toContainText("Açude");
  await expect(page.locator("main")).not.toContainText(NEW_STOP);
});

test("staff edit a timetable grid and see the preview, without saving it", async ({ page }) => {
  await signIn(page);
  await page.goto("/staff/timetables");
  await page.getByLabel("Line", { exact: true }).selectOption({ label: LINE_3 });
  await page.getByLabel("Direction").selectOption({ label: "Coimbra-B → República" });
  await page.getByLabel("Service day").selectOption({ label: "Sundays and holidays" });

  // D-2: the date defaults to tomorrow; one column per trip, one row per stop.
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const local = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  await expect(page.getByLabel("Applies from")).toHaveValue(local(tomorrow));
  const first = page.getByLabel("Trip 1, Casa do Sal", { exact: true });
  const time = await first.inputValue();
  expect(time).toMatch(/^\d{2}:\d{2}$/);

  // A wrong value is flagged in its cell and blocks the preview.
  await first.fill("25:00");
  await expect(first).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("button", { name: "Preview changes" })).toBeDisabled();
  await first.fill(time);
  await expect(first).not.toHaveAttribute("aria-invalid", "true");

  // A new trip at a chosen time goes in its place with the running times of the trip before it.
  const second = await page.getByLabel("Trip 2, Casa do Sal", { exact: true }).inputValue();
  const minutesOf = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  const gap = minutesOf(second) - minutesOf(time);
  expect(gap).toBeGreaterThan(1);
  const between = minutesOf(time) + 1;
  const clock = (total: number) => `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  const coimbra = await page.getByLabel("Trip 1, Coimbra-B", { exact: true }).inputValue();
  const leaves = clock(minutesOf(coimbra) + 1);
  await page.getByLabel("New trip leaves at").fill(leaves);
  await page.getByRole("button", { name: "Add trip" }).click();
  await expect(page.getByLabel("Trip 2, Coimbra-B", { exact: true })).toHaveValue(leaves);
  await expect(page.getByLabel("Trip 2, Casa do Sal", { exact: true })).toHaveValue(clock(between));

  // Removing a trip shows up in the preview too; going back to editing saves nothing.
  await page.getByRole("button", { name: "Remove trip 1", exact: true }).click();
  await page.getByRole("button", { name: "Preview changes" }).click();
  const preview = page.getByRole("region", { name: "Changes before saving" });
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("Added (1)");
  await expect(preview.getByRole("button", { name: "Confirm and save" })).toBeVisible();
  await preview.getByRole("button", { name: "Back to editing" }).click();
  await expect(preview).toHaveCount(0);
  await expect(page.getByRole("status").filter({ hasText: "Timetable saved" })).toHaveCount(0);
});
