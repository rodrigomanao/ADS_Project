// Feature 007 T019: server-side access to the validation operations of `ticketing` (validation-api.yaml).
import { getTicketUsage, isDecision, listValidationActivity, validateTicket } from "../lib/validations-api";

const decision = {
  id: "0b7e3c1d-5a2f-4c8e-b9d6-1e4f7a2c3b58",
  validationRequestId: "9d2e4f6a-1b3c-4d5e-8f70-a1b2c3d4e5f6",
  ticketId: "3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b",
  ticketType: "SINGLE",
  lineId: "line-1",
  directionId: "outbound",
  tripId: "t-1",
  stopId: "s-a",
  serviceDate: "2026-12-03",
  result: "ACCEPTED",
  reason: null,
  decidedAt: "2026-12-03T10:00:00Z",
  ticketExpiresAt: null,
};
const request = {
  validationRequestId: decision.validationRequestId,
  ticketId: decision.ticketId,
  lineId: "line-1",
  directionId: "outbound",
  tripId: "t-1",
  stopId: "s-a",
};

function answer(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

describe("validations-api", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("TICKETING_API_URL", "http://ticketing:8080/");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends a validation with the token and reads an accepted decision", async () => {
    fetchMock.mockResolvedValue(answer(201, decision));

    await expect(validateTicket("tok", request)).resolves.toEqual({ kind: "success", data: decision });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://ticketing:8080/api/v1/validations");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(init.body)).toEqual(request);
  });

  it("reads a refusal as a decision, and a repeat (200) the same way", async () => {
    const refused = { ...decision, result: "REFUSED", reason: "TICKET_USED" };
    fetchMock.mockResolvedValue(answer(200, refused));

    await expect(validateTicket("tok", request)).resolves.toEqual({ kind: "success", data: refused });
  });

  it("tells a reused identifier, a lost answer and a signed-out session apart", async () => {
    fetchMock.mockResolvedValueOnce(answer(409, { code: "VALIDATION_REQUEST_REUSED", message: "m", correlationId: "c" }));
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    fetchMock.mockResolvedValueOnce(answer(401, { code: "UNAUTHENTICATED" }));

    await expect(validateTicket("tok", request)).resolves.toMatchObject({ kind: "refused", code: "VALIDATION_REQUEST_REUSED" });
    await expect(validateTicket("tok", request)).resolves.toEqual({ kind: "unavailable" });
    await expect(validateTicket("tok", request)).resolves.toEqual({ kind: "unauthenticated" });
  });

  it("rejects a decision whose reason does not match its result", () => {
    expect(isDecision(decision)).toBe(true);
    expect(isDecision({ ...decision, reason: "TICKET_USED" })).toBe(false);
    expect(isDecision({ ...decision, result: "REFUSED", reason: "SOMETHING" })).toBe(false);
  });

  it("asks for the activity of a day with its filters", async () => {
    const activity = { serviceDate: "2026-12-03", accepted: 1, refused: 0, truncated: false, attempts: [decision] };
    fetchMock.mockResolvedValue(answer(200, activity));

    await expect(
      listValidationActivity("tok", { serviceDate: "2026-12-03", lineId: "line-1", result: "ACCEPTED" }),
    ).resolves.toEqual({ kind: "success", data: activity });
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://ticketing:8080/api/v1/staff/validations?serviceDate=2026-12-03&lineId=line-1&result=ACCEPTED",
    );
  });

  it("looks up one ticket", async () => {
    const usage = {
      ticketId: decision.ticketId,
      ticketType: "SINGLE",
      status: "USED",
      purchasedAt: "2026-12-02T10:00:00Z",
      expiresAt: "2027-01-01T10:00:00Z",
      attempts: [decision],
    };
    fetchMock.mockResolvedValue(answer(200, usage));

    await expect(getTicketUsage("tok", decision.ticketId)).resolves.toEqual({ kind: "success", data: usage });
    expect(fetchMock.mock.calls[0][0]).toBe(`http://ticketing:8080/api/v1/staff/tickets/${decision.ticketId}`);
  });
});
