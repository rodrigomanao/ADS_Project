// Feature 009 T030: the inbox and the unread number (FR-015 to FR-021; RNF-18; C-06; P-09; P-10).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("../lib/tickets-api", async (original) => ({
  ...(await original<typeof import("../lib/tickets-api")>()),
  listOwnTickets: vi.fn(async () => ({ kind: "success", data: [] })),
}));

import AccountPage from "../app/account/page";
import { markReadAction } from "../app/account/notifications/actions";
import NotificationsPage from "../app/account/notifications/page";
import { EXPIRED_SESSION_PATH } from "../lib/session";

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = (seconds = 3600) =>
  [encode({ alg: "RS256" }), encode({ sub: "a", profile: "PASSENGER", exp: Math.floor(Date.now() / 1000) + seconds }), "sig"].join(".");
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const refusal = (status: number, code: string) => json(status, { code, message: "No.", correlationId: "c-1" });

const line = { id: "line-1", name: "República – Serpins" };
const base = {
  id: 7,
  changeId: "change-7",
  stops: [],
  periodStart: "2026-12-03T08:00:00Z",
  periodEnd: "2026-12-03T10:30:00Z",
  because: ["República – Serpins"],
  receivedAt: "2026-12-02T18:05:00Z",
  read: false,
};
const onLine = { ...base, type: "DELAY", scope: "LINE", line, delayMinutes: 15 };
const onTrip = {
  ...base,
  type: "CANCELLATION",
  scope: "TRIP",
  line,
  tripId: "trip-1",
  direction: { id: "out", name: "República → Serpins" },
  serviceDate: "2026-12-03",
  departureAt: "2026-12-03T08:00:00Z",
};
const onStop = { ...base, type: "STOP", scope: "STOP", stops: [{ id: "me", name: "Mercado" }, { id: "sj", name: "São José" }] };

type Answers = { list?: () => Response | Promise<Response>; unread?: () => Response | Promise<Response>; mark?: () => Response };
const account = { id: "a", name: "Ana Silva", email: "ana@example.test", profile: "PASSENGER", createdAt: "2026-11-28T10:00:00Z" };

const fetchMock = vi.fn();
function notification(answers: Answers) {
  fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
    if (url.endsWith("/accounts/me")) return json(200, account);
    if (init.method === "POST") return (answers.mark ?? (() => json(500, {})))();
    if (url.endsWith("/unread-count")) return (answers.unread ?? (() => json(200, { unread: 0 })))();
    return (answers.list ?? (() => json(200, { notifications: [], more: false })))();
  });
}
const list = (notifications: object[], more = false) => notification({ list: () => json(200, { notifications, more }) });
const calls = (method: string) => (fetchMock.mock.calls as [string, RequestInit][]).filter(([, init]) => init.method === method);

beforeEach(() => {
  cookieToken = token();
  fetchMock.mockReset();
  redirect.mockClear();
  revalidatePath.mockClear();
  notification({});
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const show = async (before?: string | string[]) => render(await NotificationsPage({ searchParams: Promise.resolve({ before }) }));
const items = () => within(screen.getByRole("list", { name: "Notifications" })).getAllByRole("article");
const form = (...ids: string[]) => {
  const data = new FormData();
  for (const id of ids) data.append("notificationId", id);
  return data;
};
const mark = (...ids: string[]) => markReadAction({ outcome: "idle" }, form(...ids));

describe("the inbox", () => {
  it("lists them in the order given, each with the kind of change", async () => {
    list([{ ...onLine, id: 9 }, { ...onTrip, id: 8 }, { ...onLine, id: 7, type: "DIVERSION" }, { ...onStop, id: 6 }]);
    await show();

    expect(items().map((item) => within(item).getByRole("heading").textContent)).toEqual([
      "Delay",
      "Cancellation",
      "Diversion",
      "Stop closed",
    ]);
  });

  it("shows a change of a line: line, delay, planned period in Lisbon, reason, when received and the way to the timetables", async () => {
    list([{ ...onLine, periodStart: "2026-07-03T08:00:00Z", periodEnd: "2026-07-03T10:30:00Z", receivedAt: "2026-07-02T18:05:00Z" }]);
    await show();

    const [item] = items();
    expect(item).toHaveTextContent("Line República – Serpins");
    expect(item).toHaveTextContent("15 min late");
    expect(item).toHaveTextContent("Planned for 3 Jul 2026, 09:00 – 11:30"); // summer time
    expect(item).toHaveTextContent("Received 2 Jul 2026, 19:05");
    expect(item).toHaveTextContent("You follow República – Serpins");
    expect(within(item).getByRole("link", { name: /timetables/i })).toHaveAttribute("href", "/timetables");
    expect(item).not.toHaveTextContent("Not served");
    expect(item).not.toHaveTextContent("Trip");
  });

  it("tells a period over several days", async () => {
    list([{ ...onLine, periodEnd: "2026-12-04T00:30:00Z" }]);
    await show();

    expect(items()[0]).toHaveTextContent("Planned for 3 Dec 2026, 08:00 – 4 Dec 2026, 00:30");
  });

  it("shows a trip by line, direction, service day and departure, never by its identifier", async () => {
    list([onTrip]);
    await show();

    const [item] = items();
    expect(item).toHaveTextContent("Line República – Serpins");
    expect(item).toHaveTextContent("Trip República → Serpins on 3 Dec 2026, leaving at 08:00");
    expect(document.body).not.toHaveTextContent("trip-1");
    expect(item).not.toHaveTextContent("late");
  });

  it("keeps the service day of a trip that leaves after midnight", async () => {
    list([{ ...onTrip, departureAt: "2026-12-04T00:20:00Z" }]);
    await show();

    expect(items()[0]).toHaveTextContent("Trip República → Serpins on 3 Dec 2026, leaving at 00:20 (next day)");
  });

  it("leaves out a direction whose name is not known", async () => {
    list([{ ...onTrip, direction: { id: "dir-out", name: "dir-out" } }]);
    await show();

    expect(items()[0]).toHaveTextContent("Trip on 3 Dec 2026, leaving at 08:00");
    expect(document.body).not.toHaveTextContent("dir-out");
  });

  it("shows the stops that are not served", async () => {
    list([onStop]);
    await show();

    expect(items()[0]).toHaveTextContent("Not served: Mercado, São José");
    expect(items()[0]).not.toHaveTextContent("Line ");
  });

  it("shows the notice of the operator as text", async () => {
    const notice = `<b>Works</b> <script>alert(1)</script>`;
    list([{ ...onLine, notice }]);
    const { container } = await show();

    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(container.querySelector("script, b")).toBeNull();
  });

  describe("a timetable change (009 T050)", () => {
    const schedule = {
      id: 8,
      changeId: "change-8",
      type: "SCHEDULE",
      line,
      direction: { id: "out", name: "República → Serpins" },
      serviceDayType: "WEEKDAY",
      effectiveFrom: "2026-12-14",
      because: ["República – Serpins"],
      endingTrips: [],
      receivedAt: "2026-12-04T18:05:00Z",
      read: false,
    };

    it.each([
      ["WEEKDAY", "2026-12-14", "New timetable for weekdays, from 14 Dec 2026"],
      ["SATURDAY", "2026-07-04", "New timetable for Saturdays, from 4 Jul 2026"],
      ["SUNDAY_OR_HOLIDAY", "2026-10-25", "New timetable for Sundays and holidays, from 25 Oct 2026"],
    ])("tells the line, the direction, %s and the first day %s", async (serviceDayType, effectiveFrom, text) => {
      list([{ ...schedule, serviceDayType, effectiveFrom }]);
      await show();

      const [item] = items();
      expect(within(item).getByRole("heading")).toHaveTextContent("Timetable change");
      expect(item).toHaveTextContent("Line República – Serpins");
      expect(item).toHaveTextContent("República → Serpins");
      expect(item).toHaveTextContent(text);
      expect(item).toHaveTextContent("You follow República – Serpins");
      expect(item).toHaveTextContent("Received 4 Dec 2026, 18:05");
      expect(item).not.toHaveTextContent("Planned for");
      expect(within(item).queryByRole("link", { name: /another trip/i })).toBeNull();
      expect(within(item).getByRole("button", { name: /Mark as read: Timetable change/ })).toBeInTheDocument();
    });

    it("leaves out a direction whose name is not known", async () => {
      list([{ ...schedule, direction: { id: "outbound-x", name: "outbound-x" } }]);
      await show();

      expect(items()[0]).not.toHaveTextContent("outbound-x");
    });

    it("tells the trips that end and leads to choosing another", async () => {
      list([{ ...schedule, endingTrips: ["08:00 trip", "09:00 trip"] }]);
      await show();

      const [item] = items();
      expect(item).toHaveTextContent("You stop following from 14 Dec 2026: 08:00 trip; 09:00 trip");
      expect(within(item).getByRole("link", { name: "Choose another trip" })).toHaveAttribute("href", "/account/subscriptions");
    });

    it("shows markup in the names as text", async () => {
      const name = "<script>alert(1)</script>";
      list([{ ...schedule, line: { id: "l", name }, direction: { id: "d", name }, because: [name], endingTrips: [name] }]);
      const { container } = await show();

      expect(items()[0].textContent?.split(name)).toHaveLength(5);
      expect(container.querySelector("script")).toBeNull();
    });

    it("a kind that is not known does not stop the page, and can be marked", async () => {
      list([{ ...schedule, id: 9, type: "NEW_KIND" }, onLine]);
      await show();

      expect(items()).toHaveLength(2);
      expect(items()[0]).toHaveTextContent("Change");
      expect(items()[0]).toHaveTextContent("You follow República – Serpins");
      expect(within(items()[0]).getByRole("button", { name: /Mark as read: Change/ })).toBeInTheDocument();
    });
  });

  it("tells in words what is read, and offers to mark only what is not", async () => {
    list([{ ...onLine, id: 9 }, { ...onLine, id: 8, read: true }]);
    await show();

    const [unread, read] = items();
    expect(within(unread).getByText("Unread")).toBeInTheDocument();
    expect(within(unread).getByRole("button", { name: /^Mark as read/ })).toBeInTheDocument();
    expect(within(read).getByText("Read")).toBeInTheDocument();
    expect(within(read).queryByRole("button")).toBeNull();
  });

  it("says when there are none", async () => {
    await show();

    expect(screen.getByText("You have no notifications yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /mark/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /older|newest/i })).toBeNull();
  });

  it("leads to the older ones, from the last shown, and back", async () => {
    list([{ ...onLine, id: 90 }, { ...onLine, id: 41 }], true);
    await show();
    expect(calls("GET")[0][0]).toMatch(/\/api\/v1\/notifications$/);
    expect(screen.getByRole("link", { name: "Older" })).toHaveAttribute("href", "/account/notifications?before=41");
    expect(screen.queryByRole("link", { name: "Newest" })).toBeNull();
  });

  it("shows the older ones asked for", async () => {
    list([{ ...onLine, id: 40 }]);
    await show("41");

    expect(calls("GET")[0][0]).toMatch(/\/api\/v1\/notifications\?before=41$/);
    expect(screen.queryByRole("link", { name: "Older" })).toBeNull();
    expect(screen.getByRole("link", { name: "Newest" })).toHaveAttribute("href", "/account/notifications");
  });

  it("says when there are no older ones", async () => {
    await show("1");

    expect(screen.getByText("There are no older notifications.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Newest" })).toBeInTheDocument();
  });

  it.each([["0"], ["-1"], ["x"], ["1 "], ["1&a=2"], [""], ["12345678901234567890"], [["5", "6"]]])(
    "shows the newest with `before` %j, which is not a place",
    async (before) => {
      await show(before);

      expect(calls("GET")[0][0]).toMatch(/\/api\/v1\/notifications$/);
    },
  );

  it.each([
    ["a failure", () => Promise.reject(new TypeError("fetch failed"))],
    ["a 503", () => refusal(503, "SERVICE_UNAVAILABLE")],
    ["a 403", () => refusal(403, "FORBIDDEN")],
  ])("says it is unavailable after %s, and not that there are none", async (_case, answer) => {
    notification({ list: answer });
    await show();

    expect(screen.getByRole("alert")).toHaveTextContent("Your notifications are temporarily unavailable.");
    expect(screen.queryByText(/no notifications/i)).toBeNull();
  });

  it("only asks `notification`", async () => {
    await show();

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["without a session", () => (cookieToken = undefined)],
    ["with a session that ended", () => (cookieToken = token(-1))],
    ["when `notification` does not accept it", () => notification({ list: () => refusal(401, "UNAUTHENTICATED") })],
  ])("asks to sign in again %s", async (_case, arrange) => {
    arrange();

    await expect(show()).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith(EXPIRED_SESSION_PATH);
  });
});

describe("marking", () => {
  const unread = [{ ...onLine, id: 9 }, { ...onStop, id: 8, read: true }, { ...onTrip, id: 7 }];
  const answers = (answer: () => Response) =>
    notification({ list: () => json(200, { notifications: unread, more: true }), mark: answer });
  const ids = () => calls("POST").map(([, init]) => JSON.parse(init.body as string).notificationIds);

  it("marks one from its button", async () => {
    answers(() => json(200, { unread: 1 }));
    await show();
    await act(async () => fireEvent.click(within(items()[2]).getByRole("button", { name: /^Mark as read/ })));

    expect(ids()).toEqual([[7]]);
    expect(revalidatePath).toHaveBeenCalledWith("/account/notifications");
    expect(revalidatePath).toHaveBeenCalledWith("/account");
  });

  it("tells the header's bell that the number changed", async () => {
    const heard = vi.fn();
    window.addEventListener("metro:unread-changed", heard);
    answers(() => json(200, { unread: 1 }));
    await show();
    await act(async () => fireEvent.click(within(items()[2]).getByRole("button", { name: /^Mark as read/ })));
    window.removeEventListener("metro:unread-changed", heard);

    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("marks all the unread ones shown, and no others", async () => {
    answers(() => json(200, { unread: 0 }));
    await show();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Mark all on this page as read" })));

    expect(ids()).toEqual([[9, 7]]);
  });

  it("offers nothing to mark when everything shown is read", async () => {
    list([{ ...onLine, read: true }]);
    await show();

    expect(screen.queryByRole("button", { name: /mark/i })).toBeNull();
  });

  it.each([
    ["a failure", () => json(500, {}), "The result is not known. Trying again is safe."],
    ["a refusal", () => refusal(400, "VALIDATION_FAILED"), "The result is not known. Trying again is safe."],
    ["no permission", () => refusal(403, "FORBIDDEN"), "Your profile may not do this."],
  ])("tells %s next to the button", async (_case, answer, text) => {
    answers(answer);
    await show();
    await act(async () => fireEvent.click(within(items()[0]).getByRole("button", { name: /^Mark as read/ })));

    expect(await within(items()[0]).findByRole("alert")).toHaveTextContent(text);
  });

  it.each([[[]], [["x"]], [["0"]], [["1.5"]], [["7", "-1"]], [["1e3"]], [["12345678901234567890"]], [Array(101).fill("1")]])(
    "does not send %j",
    async (values) => {
      answers(() => json(200, { unread: 0 }));

      expect(await mark(...values)).toEqual({ outcome: "unknown" });
      expect(calls("POST")).toHaveLength(0);
    },
  );

  it("sends 100 at once", async () => {
    answers(() => json(200, { unread: 0 }));

    expect(await mark(...Array.from({ length: 100 }, (_, index) => `${index + 1}`))).toEqual({ outcome: "read" });
    expect(ids()[0]).toHaveLength(100);
  });

  it("shows what is recorded after a result that is not known", async () => {
    answers(() => json(500, {}));
    await mark("9");

    expect(revalidatePath).toHaveBeenCalledWith("/account/notifications");
  });

  it.each([
    ["no session", () => (cookieToken = undefined), 0],
    ["a session that ended", () => (cookieToken = token(-1)), 0],
    ["a session `notification` does not accept", () => answers(() => refusal(401, "UNAUTHENTICATED")), 1],
  ])("asks to sign in again with %s", async (_case, arrange, sent) => {
    arrange();

    await expect(mark("9")).rejects.toThrow("redirect");
    expect(redirect).toHaveBeenCalledWith(EXPIRED_SESSION_PATH);
    expect(calls("POST")).toHaveLength(sent);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("does not hide the redirect of an ended session behind a message", async () => {
    answers(() => refusal(401, "UNAUTHENTICATED"));
    await show();
    const press = act(async () => fireEvent.click(within(items()[0]).getByRole("button", { name: /^Mark as read/ })));

    await expect(press).rejects.toThrow("redirect"); // it reaches Next.js
    expect(redirect).toHaveBeenCalledWith(EXPIRED_SESSION_PATH);
    expect(screen.queryByText(/result is not known/)).toBeNull();
  });
});

describe("the unread number of the account page", () => {
  const showAccount = async () => act(async () => void render(await AccountPage()));
  const link = () => screen.getByRole("link", { name: /^Notifications/ });

  it.each([
    [1, "1 unread"],
    [12, "12 unread"],
  ])("shows %i next to the link", async (unread, text) => {
    notification({ unread: () => json(200, { unread }) });
    await showAccount();

    expect(link()).toHaveAttribute("href", "/account/notifications");
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it("shows nothing when all is read", async () => {
    await showAccount();

    expect(link()).toBeInTheDocument();
    expect(screen.queryByText(/unread/)).toBeNull();
  });

  it.each([
    ["a failure", () => Promise.reject(new TypeError("fetch failed"))],
    ["a 503", () => refusal(503, "SERVICE_UNAVAILABLE")],
    ["a 401", () => refusal(401, "UNAUTHENTICATED")],
    ["a 403", () => refusal(403, "FORBIDDEN")],
  ])("is absent after %s, and the page stays", async (_case, unread) => {
    notification({ unread });
    await showAccount();

    expect(screen.getByLabelText("Name")).toHaveValue("Ana Silva");
    expect(link()).toBeInTheDocument();
    expect(screen.queryByText(/unread/)).toBeNull();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("does not hold the page: it comes after", async () => {
    let answer: (response: Response) => void = () => {};
    notification({ unread: () => new Promise<Response>((resolve) => (answer = resolve)) });
    await showAccount();

    expect(screen.getByLabelText("Name")).toHaveValue("Ana Silva");
    expect(link()).toBeVisible();
    expect(screen.queryByText(/unread/)).toBeNull();

    await act(async () => answer(json(200, { unread: 4 })));
    expect(await screen.findByText("4 unread")).toBeInTheDocument();
  });

  it("is not asked for without a session", async () => {
    cookieToken = undefined;
    await AccountPage().catch(() => {});

    expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/unread-count"))).toHaveLength(0);
  });
});
