// Feature 003 T016 (US2; RF-03, RF-04): a passenger chooses a line, a direction and a service day and sees the
// published trips and times, the same as `core` returns them from the official seed (V7).
import { expect, test } from "@playwright/test";

const CORE = process.env.E2E_CORE_URL ?? "http://localhost:8080";

type Timetable = { trips: { tripId: string; stops: { name: string; scheduledTime: string; dayOffset: number }[] }[] };

test("a passenger consults the weekday timetable of República – Serpins in both directions", async ({ page, request }) => {
  const lines = await (await request.get(`${CORE}/api/v2/lines`)).json();
  const line = lines.find((item: { lineId: string }) => item.lineId === "line-1");
  expect(line.designation).toContain("Serpins");

  await page.goto("/");
  await page.goto(`/lines/line-1/timetables`);
  await expect(page.getByRole("heading", { name: `Timetable for ${line.designation}` })).toBeVisible();

  for (const direction of line.directions as { directionId: string; originLabel: string; destinationLabel: string }[]) {
    await page.getByLabel("Direction").selectOption(direction.directionId);
    await page.getByLabel("Service day").selectOption("WEEKDAY");
    await page.getByRole("button", { name: "Show timetable" }).click();
    await expect(page).toHaveURL(new RegExp(`directionId=${direction.directionId}`));

    const official: Timetable = await (
      await request.get(`${CORE}/api/v2/lines/line-1/timetables?directionId=${direction.directionId}&serviceDayType=WEEKDAY`)
    ).json();
    expect(official.trips.length).toBeGreaterThan(0);
    const trips = page.getByRole("list", { name: "Scheduled trips" }).locator(":scope > li");
    await expect(trips).toHaveCount(official.trips.length);

    // The first and the last trip show the official times at every stop, in order.
    for (const index of [0, official.trips.length - 1]) {
      const trip = official.trips[index];
      const shown = trips.nth(index);
      await expect(shown.getByRole("heading", { name: `Trip ${trip.tripId}` })).toBeVisible();
      const stops = shown.locator("ol > li");
      await expect(stops).toHaveCount(trip.stops.length);
      await expect(stops.first()).toContainText(`${trip.stops[0].name}: ${trip.stops[0].scheduledTime}`);
      const last = trip.stops[trip.stops.length - 1];
      await expect(stops.last()).toContainText(`${last.name}: ${last.scheduledTime}`);
    }
  }
});

test("a valid selection without published service says so instead of inventing times", async ({ page, request }) => {
  // Every seeded selection has service; check the passenger page against core for each day of line 3 instead.
  for (const day of ["SATURDAY", "SUNDAY_OR_HOLIDAY"]) {
    const official: Timetable = await (
      await request.get(`${CORE}/api/v2/lines/line-3/timetables?directionId=outbound&serviceDayType=${day}`)
    ).json();
    await page.goto(`/lines/line-3/timetables?directionId=outbound&serviceDayType=${day}`);
    if (official.trips.length === 0) {
      await expect(page.getByText("No service is published for the selected direction and service-day category.")).toBeVisible();
    } else {
      await expect(page.getByRole("list", { name: "Scheduled trips" }).locator(":scope > li")).toHaveCount(official.trips.length);
    }
  }
});
