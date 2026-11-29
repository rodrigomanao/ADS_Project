import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLineStops, getLines } from "../lib/core-api";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("core API contract client", () => {
  it("loads available lines from the public lines endpoint", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify([{ lineId: "line-1", designation: "Line 1" }]), { status: 200 }),
    );

    await expect(getLines()).resolves.toEqual({
      kind: "success",
      data: [{ lineId: "line-1", designation: "Line 1" }],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8080/api/v1/lines",
      expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }),
    );
  });

  it("requests only the selected line's ordered stops", async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          lineId: "line 1",
          stops: [{ stopId: "stop-a", name: "A" }],
        }),
        { status: 200 },
      ),
    );

    await expect(getLineStops("line 1")).resolves.toEqual({
      kind: "success",
      data: { lineId: "line 1", stops: [{ stopId: "stop-a", name: "A" }] },
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8080/api/v1/lines/line%201/stops",
      expect.objectContaining({ cache: "no-store", signal: expect.any(AbortSignal) }),
    );
  });

  it("keeps a missing line distinct from service unavailability", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(getLineStops("missing")).resolves.toEqual({ kind: "not-found" });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await expect(getLineStops("line-1")).resolves.toEqual({ kind: "unavailable" });
  });

  it("maps a network failure to an explicit unavailable result", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    await expect(getLines()).resolves.toEqual({ kind: "unavailable" });
  });

  it("maps a stalled fetch timeout to unavailable", async () => {
    const timeout = new AbortController();
    const timeoutMock = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    fetchMock.mockImplementation((_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error("Expected the core request to have an abort signal."));
          return;
        }
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      }),
    );

    const result = getLines();
    expect(timeoutMock).toHaveBeenCalledWith(5000);
    timeout.abort(new DOMException("Request timed out.", "TimeoutError"));

    await expect(result).resolves.toEqual({ kind: "unavailable" });
  });

  it("maps a response body that stalls until timeout to unavailable", async () => {
    const timeout = new AbortController();
    const timeoutMock = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    const response = new Response(null, { status: 200 });
    vi.spyOn(response, "json").mockImplementation(
      () =>
        new Promise<never>((_resolve, reject) => {
          if (timeout.signal.aborted) {
            reject(timeout.signal.reason);
            return;
          }
          timeout.signal.addEventListener("abort", () => reject(timeout.signal.reason), { once: true });
        }),
    );
    fetchMock.mockResolvedValue(response);

    const result = getLines();
    expect(timeoutMock).toHaveBeenCalledWith(5000);
    timeout.abort(new DOMException("Request timed out.", "TimeoutError"));

    await expect(result).resolves.toEqual({ kind: "unavailable" });
  });
});
