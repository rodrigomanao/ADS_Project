// Feature 009 T017: the page of subscriptions and preferences (FR-001 to FR-007, FR-020, FR-021; RNF-18; P-10).
import { readFileSync } from "node:fs";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLineStops, getLineTimetable, getLines } from "../lib/core-api";
import { clearTimetableCache } from "../lib/timetable-cache";

const redirect = vi.fn((url: string) => {
  throw Object.assign(new Error("redirect"), { digest: `NEXT_REDIRECT;replace;${url};307;` });
});
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  redirect: (url: string) => redirect(url),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));

let cookieToken: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "metro_session" && cookieToken ? { name, value: cookieToken } : undefined),
  }),
}));
vi.mock("../lib/core-api", async (original) => ({
  ...(await original<typeof import("../lib/core-api")>()),
  getLines: vi.fn(),
  getLineStops: vi.fn(),
  getLineTimetable: vi.fn(),
}));

import { cancelAction, followAction, preferenceAction, tripChoices } from "../app/account/subscriptions/actions";
import SubscriptionsPage from "../app/account/subscriptions/page";
import { EXPIRED_SESSION_PATH } from "../lib/session";

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = (seconds = 3600) =>
  [encode({ alg: "RS256" }), encode({ sub: "a", profile: "PASSENGER", exp: Math.floor(Date.now() / 1000) + seconds }), "sig"].join(".");
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const refusal = (status: number, code: string) => json(status, { code, message: "No.", correlationId: "c-1" });

const line = { kind: "LINE", targetId: "line-1", label: "República – Serpins", createdAt: "2026-12-03T10:00:00Z" };
const stop = { kind: "STOP", targetId: "me", label: "Mercado", createdAt: "2026-12-03T09:00:00Z" };
const trip = {
  kind: "TRIP",
  targetId: "trip-1",
  label: "08:00 República → Mercado, weekdays (República – Serpins)",
  createdAt: "2026-12-03T08:00:00Z",
};
const preferences = (off: string[] = []) =>
  ["DELAY", "CANCELLATION", "DIVERSION", "STOP", "SCHEDULE"].map((changeType) => ({ changeType, enabled: !off.includes(changeType) }));

type Answers = { subscriptions?: () => Response; preferences?: () => Response; change?: () => Response | Promise<Response> };

const fetchMock = vi.fn();
/** What `notification` answers: the lists, and one answer for anything that changes something. */
function notification(answers: Answers) {
  fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
    if (init.method !== "GET") return (answers.change ?? (() => json(500, {})))();
    if (url.endsWith("/subscriptions")) return (answers.subscriptions ?? (() => json(200, [])))();
    return (answers.preferences ?? (() => json(200, preferences())))();
  });
}
const changes = () => (fetchMock.mock.calls as [string, RequestInit][]).filter(([, init]) => init.method !== "GET");

beforeEach(() => {
  cookieToken = token();
  clearTimetableCache();
  fetchMock.mockReset();
  redirect.mockClear();
  revalidatePath.mockClear();
  notification({});
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.mocked(getLines)
    .mockReset()
    .mockResolvedValue({
      kind: "success",
      data: [
        {
          lineId: "line-1",
          designation: "República – Serpins",
          directions: [
            { directionId: "out", originLabel: "República", destinationLabel: "Serpins" },
            { directionId: "ret", originLabel: "Serpins", destinationLabel: "República" },
          ],
        },
        {
          lineId: "line-2",
          designation: "Coimbra-B – Serpins",
          directions: [{ directionId: "out", originLabel: "Coimbra-B", destinationLabel: "Serpins" }],
        },
      ],
    });
  vi.mocked(getLineStops)
    .mockReset()
    .mockImplementation(async (lineId, directionId) => ({
      kind: "success",
      data: {
        lineId,
        directionId,
        stops:
          lineId === "line-1"
            ? [
                { stopId: "re", name: "República" },
                { stopId: "me", name: "Mercado" },
              ]
            : [{ stopId: "cb", name: "Coimbra-B" }],
      },
    }));
  vi.mocked(getLineTimetable)
    .mockReset()
    .mockImplementation(async (lineId, directionId, serviceDayType) => ({
      kind: "success",
      data: {
        lineId,
        directionId,
        serviceDayType,
        source: null,
        trips: [
          {
            tripId: `${directionId}-${serviceDayType}-late`,
            stops: [
              { stopId: "re", name: "República", scheduledTime: "00:20", dayOffset: 1 },
              { stopId: "me", name: "Mercado", scheduledTime: "00:30", dayOffset: 1 },
            ],
          },
          {
            tripId: `${directionId}-${serviceDayType}-early`,
            stops: [
              { stopId: "re", name: "República", scheduledTime: "07:10", dayOffset: 0 },
              { stopId: "me", name: "Mercado", scheduledTime: "07:20", dayOffset: 0 },
            ],
          },
          { tripId: "empty", stops: [] },
        ],
      },
    }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const show = async () => render(await SubscriptionsPage());
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.append(name, value);
  return data;
};
const follow = (kind: string, targetId: string) => followAction({ outcome: "idle" }, form({ kind, targetId }));
const followForm = () => screen.getByRole("form", { name: "Follow a line, stop or trip" });
const chooseLine = () => fireEvent.click(screen.getByRole("radio", { name: "República – Serpins" }));
const texts = (select: HTMLElement) =>
  within(select)
    .getAllByRole("option")
    .map((option) => option.textContent);

describe("what the passenger follows", () => {
  it("lists every subscription in the order given, with its name and kind", async () => {
    notification({ subscriptions: () => json(200, [line, stop, trip]) });
    await show();

    const items = within(screen.getByRole("list", { name: "What you follow" })).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Line");
    expect(items[0]).toHaveTextContent("República – Serpins");
    expect(items[1]).toHaveTextContent("Stop");
    expect(items[2]).toHaveTextContent("Trip");
    expect(items[2]).toHaveTextContent("08:00 República → Mercado, weekdays");
    expect(document.body).not.toHaveTextContent("trip-1");
  });

  it("says when there is nothing", async () => {
    await show();
    expect(screen.getByText("You do not follow anything yet.")).toBeVisible();
  });

  it("says when it is unavailable, which is not the same as nothing", async () => {
    const down = () => refusal(503, "SERVICE_UNAVAILABLE");
    notification({ subscriptions: down, preferences: down });
    await show();

    expect(screen.getByText("What you follow is temporarily unavailable. Try again in a moment.")).toBeVisible();
    expect(screen.getByText("Your choices are temporarily unavailable. Try again in a moment.")).toBeVisible();
    expect(screen.queryByText("You do not follow anything yet.")).toBeNull();
  });

  it("shows the list and the choices when the network is unavailable", async () => {
    vi.mocked(getLines).mockResolvedValue({ kind: "unavailable" });
    notification({ subscriptions: () => json(200, [line]) });
    await show();

    expect(screen.getByText("República – Serpins")).toBeVisible();
    expect(screen.getAllByRole("switch")).toHaveLength(5);
    expect(screen.getByText("Lines and stops are temporarily unavailable, so nothing can be followed now.")).toBeVisible();
    expect(screen.queryByRole("form", { name: "Follow a line, stop or trip" })).toBeNull();
  });

  it("shows the list when only the stops are unavailable", async () => {
    vi.mocked(getLineStops).mockResolvedValue({ kind: "unavailable" });
    notification({ subscriptions: () => json(200, [line]) });
    await show();

    expect(screen.getByText("República – Serpins")).toBeVisible();
    expect(screen.queryByRole("form", { name: "Follow a line, stop or trip" })).toBeNull();
  });

  it.each([
    ["no session", undefined],
    ["an ended session", token(-10)],
  ])("asks to sign in with %s", async (_case, value) => {
    cookieToken = value;
    await expect(SubscriptionsPage()).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith(EXPIRED_SESSION_PATH);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks to sign in when notification refuses the token", async () => {
    notification({ preferences: () => refusal(401, "UNAUTHENTICATED") });
    await expect(SubscriptionsPage()).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith(EXPIRED_SESSION_PATH);
  });
});

describe("following", () => {
  it("follows a line", async () => {
    notification({ change: () => json(201, line) });
    await show();
    chooseLine();
    fireEvent.submit(followForm());

    expect(await screen.findByText("República – Serpins was added to what you follow.")).toBeVisible();
    expect(changes()).toHaveLength(1);
    expect(changes()[0][0]).toMatch(/\/subscriptions\/lines\/line-1$/);
    expect(revalidatePath).toHaveBeenCalledWith("/account/subscriptions");
  });

  it("follows a stop of the chosen line", async () => {
    notification({ change: () => json(201, stop) });
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    chooseLine();
    const select = screen.getByLabelText("Stop", { selector: "select" });
    expect(texts(select)).toEqual(["Choose a stop", "República", "Mercado"]);
    fireEvent.change(select, { target: { value: "me" } });
    fireEvent.submit(followForm());

    expect(await screen.findByText("Mercado was added to what you follow.")).toBeVisible();
    expect(changes()[0][0]).toMatch(/\/subscriptions\/stops\/me$/);
  });

  it("follows a trip of a line, direction and kind of day, in order of departure", async () => {
    notification({ change: () => json(201, trip) });
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Trip" }));
    chooseLine();
    fireEvent.change(screen.getByLabelText("Direction"), { target: { value: "ret" } });
    fireEvent.change(screen.getByLabelText("Kind of day"), { target: { value: "SATURDAY" } });
    const select = screen.getByLabelText("Trip", { selector: "select" });
    await waitFor(() =>
      expect(texts(select)).toEqual(["Choose a trip", "07:10 República → Mercado", "00:20 (next day) República → Mercado"]),
    );
    fireEvent.change(select, { target: { value: "ret-SATURDAY-early" } });
    fireEvent.submit(followForm());

    expect(await screen.findByText(`${trip.label} was added to what you follow.`)).toBeVisible();
    expect(changes()[0][0]).toMatch(/\/subscriptions\/trips\/ret-SATURDAY-early$/);
  });

  it("another kind of day forgets the chosen trip", async () => {
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Trip" }));
    chooseLine();
    const select = screen.getByLabelText("Trip", { selector: "select" });
    await waitFor(() => expect(texts(select)).toHaveLength(3));
    fireEvent.change(select, { target: { value: "out-WEEKDAY-early" } });
    fireEvent.change(screen.getByLabelText("Kind of day"), { target: { value: "SATURDAY" } });
    expect(select).toHaveValue("");
    fireEvent.submit(followForm());

    expect(await screen.findByText("Choose what to follow first.")).toBeVisible();
    expect(changes()).toHaveLength(0);
  });

  it("says when the trips cannot be read", async () => {
    vi.mocked(getLineTimetable).mockResolvedValue({ kind: "unavailable" });
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Trip" }));
    chooseLine();

    expect(await screen.findByText("Trips are temporarily unavailable.")).toBeVisible();
  });

  it("a late answer of an earlier choice is not shown", async () => {
    const pending: ((value: Awaited<ReturnType<typeof getLineTimetable>>) => void)[] = [];
    vi.mocked(getLineTimetable).mockImplementation(() => new Promise((resolve) => pending.push(resolve)));
    const answer = (serviceDayType: "WEEKDAY" | "SATURDAY", time: string) => ({
      kind: "success" as const,
      data: {
        lineId: "line-1",
        directionId: "out",
        serviceDayType,
        source: null,
        trips: [{ tripId: time, stops: [{ stopId: "a", name: "A", scheduledTime: time, dayOffset: 0 }] }],
      },
    });
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Trip" }));
    chooseLine();
    await waitFor(() => expect(pending).toHaveLength(1));
    fireEvent.change(screen.getByLabelText("Kind of day"), { target: { value: "SATURDAY" } });
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1](answer("SATURDAY", "09:00"));
    expect(await screen.findByRole("option", { name: "09:00 A → A" })).toBeInTheDocument();
    pending[0](answer("WEEKDAY", "08:00"));
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(screen.queryByRole("option", { name: "08:00 A → A" })).toBeNull();
    expect(screen.getByRole("option", { name: "09:00 A → A" })).toBeInTheDocument();
  });

  it("asks for a choice before sending", async () => {
    await show();
    fireEvent.submit(followForm());

    expect(await screen.findByText("Choose what to follow first.")).toBeVisible();
    expect(changes()).toHaveLength(0);
  });

  it.each([
    ["already", () => json(200, line), "You already followed República – Serpins."],
    ["not found", () => refusal(404, "TARGET_NOT_FOUND"), "This line, stop or trip no longer exists."],
    ["network", () => refusal(503, "NETWORK_UNAVAILABLE"), "It could not be checked now, so nothing was saved. Try again in a moment."],
    ["down", () => refusal(503, "SERVICE_UNAVAILABLE"), "The result is not known. Trying again is safe."],
    ["refused", () => refusal(400, "VALIDATION_FAILED"), "The result is not known. Trying again is safe."],
    ["not allowed", () => refusal(403, "FORBIDDEN"), "Your profile may not do this."],
    ["no answer", () => Promise.reject(new TypeError("fetch failed")), "The result is not known. Trying again is safe."],
  ])("says what happened: %s", async (_case, change, message) => {
    notification({ change });
    await show();
    chooseLine();
    fireEvent.submit(followForm());

    expect(await screen.findByText(message)).toBeVisible();
    expect(changes()).toHaveLength(1);
    expect(screen.getByRole("radio", { name: "República – Serpins" })).toBeChecked();
  });

  it("keeps the form, the choice and the message when the network goes down meanwhile", async () => {
    notification({ change: () => refusal(503, "NETWORK_UNAVAILABLE") });
    const { rerender } = await show();
    chooseLine();
    clearTimetableCache();
    vi.mocked(getLines).mockResolvedValue({ kind: "unavailable" });
    fireEvent.submit(followForm());
    await waitFor(() => expect(changes()).toHaveLength(1));
    rerender(await SubscriptionsPage()); // what the server sends after the form

    expect(await screen.findByText("It could not be checked now, so nothing was saved. Try again in a moment.")).toBeVisible();
    expect(screen.getByRole("radio", { name: "República – Serpins" })).toBeChecked();
  });

  it("refuses a kind that does not exist without asking notification", async () => {
    expect(await follow("ROUTE", "x")).toEqual({ outcome: "choose" });
    expect(await follow("LINE", "")).toEqual({ outcome: "choose" });
    expect(await followAction({ outcome: "idle" }, new FormData())).toEqual({ outcome: "choose" });
    expect(changes()).toHaveLength(0);
  });
});

describe("the trips offered", () => {
  it.each([
    ["a line", ["nothing", "out", "WEEKDAY"]],
    ["a direction", ["line-1", "nothing", "WEEKDAY"]],
    ["a day", ["line-1", "out", "nothing"]],
  ])("are none for %s that does not exist, without asking for a timetable", async (_case, [lineId, direction, day]) => {
    expect(await tripChoices(lineId, direction, day)).toEqual({ kind: "unavailable" });
    expect(getLineTimetable).not.toHaveBeenCalled();
  });
});

describe("cancelling", () => {
  const cancel = () => cancelAction({ outcome: "idle" }, form({ kind: "LINE", targetId: "line-1" }));

  it("cancels, and again", async () => {
    notification({ subscriptions: () => json(200, [line]), change: () => new Response(null, { status: 204 }) });
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Stop following República – Serpins" }));
    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0][0]).toMatch(/\/subscriptions\/lines\/line-1$/);
    expect(changes()[0][1].method).toBe("DELETE");
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/account/subscriptions"));

    expect(await cancel()).toEqual({ outcome: "cancelled" });
    expect(await cancel()).toEqual({ outcome: "cancelled" });
  });

  it("says when the result is not known", async () => {
    notification({ subscriptions: () => json(200, [line]), change: () => refusal(503, "SERVICE_UNAVAILABLE") });
    await show();
    fireEvent.click(screen.getByRole("button", { name: "Stop following República – Serpins" }));

    expect(await screen.findByText("The result is not known. Trying again is safe.")).toBeVisible();
  });

  it("refuses a kind that does not exist", async () => {
    expect(await cancelAction({ outcome: "idle" }, form({ kind: "X", targetId: "line-1" }))).toEqual({ outcome: "unknown" });
    expect(changes()).toHaveLength(0);
  });
});

describe("preferences", () => {
  it("shows the five kinds with their state", async () => {
    notification({ preferences: () => json(200, preferences(["DIVERSION"])) });
    await show();

    const shown = screen.getAllByRole("switch").map((item) => [item.getAttribute("aria-label"), item.getAttribute("aria-checked")]);
    expect(shown).toEqual([
      ["Delays", "true"],
      ["Cancellations", "true"],
      ["Diversions", "false"],
      ["Stops not served", "true"],
      ["Timetable changes", "true"],
    ]);
  });

  it.each([
    ["Delays", "DELAY", false],
    ["Diversions", "DIVERSION", true],
    ["Timetable changes", "SCHEDULE", false],
  ])("changes %s", async (name, changeType, enabled) => {
    notification({ preferences: () => json(200, preferences(["DIVERSION"])), change: () => json(200, { changeType, enabled }) });
    await show();
    fireEvent.click(screen.getByRole("switch", { name }));

    await waitFor(() => expect(changes()).toHaveLength(1));
    expect(changes()[0][0]).toMatch(new RegExp(`/preferences/${changeType}$`));
    expect(JSON.parse(changes()[0][1].body as string)).toEqual({ enabled });
    await waitFor(() => expect(revalidatePath).toHaveBeenCalledWith("/account/subscriptions"));
  });

  it("says when the result is not known", async () => {
    notification({ change: () => refusal(503, "SERVICE_UNAVAILABLE") });
    await show();
    fireEvent.click(screen.getByRole("switch", { name: "Delays" }));

    expect(await screen.findByText("The result is not known. Trying again is safe.")).toBeVisible();
  });

  it("refuses a kind or value that does not exist", async () => {
    const wrong: Record<string, string>[] = [
      { changeType: "X", enabled: "true" },
      { changeType: "DELAY", enabled: "maybe" },
    ];
    for (const values of wrong) {
      expect(await preferenceAction({ outcome: "idle" }, form(values))).toEqual({ outcome: "unknown" });
    }
    expect(changes()).toHaveLength(0);
  });
});

describe("a form whose session ended", () => {
  const forms: [string, () => Promise<unknown>][] = [
    ["following", () => follow("LINE", "line-1")],
    ["cancelling", () => cancelAction({ outcome: "idle" }, form({ kind: "LINE", targetId: "line-1" }))],
    ["a preference", () => preferenceAction({ outcome: "idle" }, form({ changeType: "DELAY", enabled: "false" }))],
  ];

  describe.each(forms)("%s", (_name, run) => {
    it.each([
      ["no cookie", undefined],
      ["an ended cookie", token(-10)],
    ])("asks to sign in again, by a relative address: %s", async (_case, value) => {
      cookieToken = value;
      await expect(run()).rejects.toThrow("redirect");
      expect(redirect).toHaveBeenCalledWith(EXPIRED_SESSION_PATH);
      expect(EXPIRED_SESSION_PATH).toMatch(/^\/[^/]/);
      expect(changes()).toHaveLength(0);
    });

    it("asks to sign in again when notification refuses the token", async () => {
      notification({ change: () => refusal(401, "UNAUTHENTICATED") });
      await expect(run()).rejects.toThrow("redirect");
      expect(redirect).toHaveBeenCalledWith(EXPIRED_SESSION_PATH);
    });
  });
});

it("uses nothing that browsers lack on plain HTTP", () => {
  for (const file of ["FollowForm.tsx", "CancelForm.tsx", "PreferenceForm.tsx", "state.ts"]) {
    expect(readFileSync(`app/account/subscriptions/${file}`, "utf8")).not.toMatch(/randomUUID|crypto\./);
  }
});

it("the account page links here", () => {
  expect(readFileSync("app/account/page.tsx", "utf8")).toContain('href="/account/subscriptions"');
});
