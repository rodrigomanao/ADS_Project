import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getLineStops, getLines } from "../lib/core-api";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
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
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8080/api/v1/lines", { cache: "no-store" });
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
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8080/api/v1/lines/line%201/stops", {
      cache: "no-store",
    });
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
});
