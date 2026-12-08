// Feature 012 (RNF-12, RNF-18): the passenger's main journeys end to end, through the gateway, as a passenger uses
// the site: consultation, an account, a purchase, a validation, following a line, a notification, and the error
// messages on the way.
//
// One passenger is registered per run (`e2e-<time>@example.test`) and used by every journey, in order: the gateway
// allows each address 5 sign-ins and registrations a minute (RNF-11), and a run makes 4 (this registration, a second
// one with the same email, one wrong sign-in, and the staff sign-in). Wait a minute between two runs.
// The run writes test data (the account, one single ticket, one validation, and a one-hour delay on line 1 that it
// closes): run it on the local stack (`npm run e2e`) or, knowingly, on the development VM; never on production.
// The notification journey needs a staff account (E2E_STAFF_EMAIL, E2E_STAFF_PASSWORD) and is skipped without it.
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";

const UNAVAILABLE = /temporarily unavailable/i;
const LINE = "República – Serpins";
const PASSWORD = "e2e-Passw0rd-012";

test.describe.configure({ mode: "serial" });

let email = "";
let passenger: BrowserContext | undefined;

async function asPassenger(browser: Browser): Promise<Page> {
  passenger ??= await browser.newContext();
  return passenger.newPage();
}

async function follow(page: Page) {
  await page.goto("/account/subscriptions");
  const form = page.getByRole("form", { name: "Follow a line, stop or trip" });
  await form.locator("label").filter({ hasText: LINE }).click();
  await form.getByRole("button", { name: "Follow" }).click();
  await expect(page.getByRole("region", { name: "What you follow" }).getByText(LINE)).toBeVisible();
}

test.afterAll(async () => {
  await passenger?.close();
});

test("consultation: the network, a line's stops and the timetables answer without an account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "MetroIsJustABus" })).toBeVisible();
  await expect(page.getByText(LINE).first()).toBeVisible();

  await page.goto("/lines/line-1/stops");
  await expect(page.getByText("Serpins").first()).toBeVisible();
  await expect(page.getByText(UNAVAILABLE)).toHaveCount(0);

  await page.goto("/timetables");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(UNAVAILABLE)).toHaveCount(0);
});

test("account: register as a passenger and land on the account", async ({ browser }) => {
  const page = await asPassenger(browser);
  email = `e2e-${Date.now()}@example.test`;
  await page.goto("/register");
  await page.getByLabel("Name").fill("Ana Viajante");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/account/);
  await expect(page.getByRole("link", { name: /My account \(Ana Viajante\)/ })).toBeVisible();
});

test("errors are said plainly: a wrong password, an email already used", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(`nobody-${Date.now()}@example.test`);
  await page.getByRole("textbox", { name: "Password" }).fill("wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email or password is incorrect." })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/register");
  await page.getByLabel("Name").fill("Ana Outra");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/register/);
  await expect(page.getByText(/already/i)).toBeVisible();
});

test("purchase and validation: buy a single ticket, validate it once; then it is no longer offered", async ({
  browser,
}) => {
  const page = await asPassenger(browser);
  await page.goto("/tickets");
  await page
    .locator("label")
    .filter({ hasText: /^Single ticket/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Buy 1 ticket" }).click();
  await page.getByRole("button", { name: /^Pay / }).click();
  await expect(page.getByText("Purchase confirmed.")).toBeVisible();

  await page.goto("/account/tickets");
  const ticket = page.getByRole("article", { name: "Single ticket" });
  await expect(ticket).toHaveCount(1);
  await expect(ticket.getByText("Active")).toBeVisible();

  await ticket.getByRole("link", { name: "Validate" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Validate a ticket" })).toBeVisible();
  await page.getByRole("button", { name: "Validate" }).click();
  await expect(page.getByText("Ticket validated. Have a good trip.")).toBeVisible();

  // A single ticket is one journey: it is no longer active, nor offered for validation.
  await page.goto("/account/validate");
  await expect(page.getByText("You have no active tickets to validate.")).toBeVisible();
  await page.goto("/account/tickets");
  await expect(page.getByRole("article", { name: "Single ticket" }).getByText("Active")).toHaveCount(0);
});

test("subscription: follow a line, turn a kind of change off and on, stop following", async ({ browser }) => {
  const page = await asPassenger(browser);
  await page.goto("/account/subscriptions");
  await expect(page.getByText("You do not follow anything yet.")).toBeVisible();
  await follow(page);

  await page.getByRole("switch", { name: "Delays" }).click();
  await expect(page.getByRole("switch", { name: "Delays" })).not.toBeChecked();
  await page.reload();
  await expect(page.getByRole("switch", { name: "Delays" })).not.toBeChecked();
  await page.getByRole("switch", { name: "Delays" }).click();
  await expect(page.getByRole("switch", { name: "Delays" })).toBeChecked();

  await page.getByRole("region", { name: "What you follow" }).getByRole("button").first().click();
  await expect(page.getByText("You do not follow anything yet.")).toBeVisible();
});

test.describe("notification of a disruption (needs a staff account)", () => {
  const staffEmail = process.env.E2E_STAFF_EMAIL;
  const staffPassword = process.env.E2E_STAFF_PASSWORD;
  test.skip(!staffEmail || !staffPassword, "E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD are needed");

  test("a passenger who follows a line is told when staff record a delay on it", async ({ browser }) => {
    const page = await asPassenger(browser);
    await follow(page);

    const notice = `E2E 012 delay ${Date.now()}`;
    const staffContext = await browser.newContext();
    const staff = await staffContext.newPage();
    await staff.goto("/login");
    await staff.getByLabel("Email").fill(staffEmail!);
    await staff.getByRole("textbox", { name: "Password" }).fill(staffPassword!);
    await staff.getByRole("button", { name: "Sign in" }).click();
    await staff.waitForURL((url) => !url.pathname.startsWith("/login"));
    await staff.goto("/staff/disruptions");
    const record = staff.getByRole("form", { name: "Record a disruption" });
    await record.getByRole("button", { name: /^Delay/ }).click();
    await record.locator("label").filter({ hasText: LINE }).click();
    await record.getByRole("group", { name: "End after" }).getByRole("button", { name: "1 h" }).click();
    await record.getByRole("textbox", { name: "Delay (minutes)" }).fill("5");
    await record.getByRole("textbox", { name: "Notice" }).fill(notice);
    await record.getByRole("button", { name: "Record disruption" }).click();
    const recorded = staff.getByRole("listitem").filter({ hasText: notice });
    await expect(recorded).toBeVisible();

    // The event goes core → RabbitMQ → notification; the inbox is read again until it arrives.
    await expect(async () => {
      await page.goto("/account/notifications");
      await expect(page.getByText(notice)).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 60_000 });

    // Close the test disruption, so passengers do not keep seeing it.
    const close = recorded.getByRole("button", { name: /close|end/i });
    if (await close.count()) {
      await close.first().click();
      const confirm = staff.getByRole("button", { name: /close|confirm|end/i });
      if (await confirm.count()) await confirm.last().click();
    }
    await staffContext.close();
  });
});
