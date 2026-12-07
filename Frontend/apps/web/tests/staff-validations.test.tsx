import { beforeEach, describe, expect, it, vi } from "vitest";

const { redirect } = vi.hoisted(() => ({
  redirect: vi.fn((url: string): never => {
    throw new Error(`redirect ${url}`);
  }),
}));
vi.mock("next/navigation", () => ({ redirect }));

import StaffValidationsPage from "../app/staff/validations/page";

const open = (params: Record<string, string>) => StaffValidationsPage({ searchParams: Promise.resolve(params) });

// The validation activity is shown in the staff history (007 US3 moved there on 2026-12-07); the old address sends
// each query to the same records.
describe("/staff/validations", () => {
  beforeEach(() => {
    redirect.mockClear();
  });

  it("sends a day's activity, with its filters, to the history's validations", async () => {
    await expect(open({ date: "2026-12-03", line: "line-1", result: "REFUSED" })).rejects.toThrow();
    expect(redirect).toHaveBeenCalledWith(
      "/staff/history?tab=validations&from=2026-12-03&to=2026-12-03&line=line-1&result=REFUSED",
    );
  });

  it("sends a ticket look-up to the history's tickets", async () => {
    await expect(open({ ticket: "3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b" })).rejects.toThrow();
    expect(redirect).toHaveBeenCalledWith("/staff/history?tab=tickets&ticket=3c5e7a9b-2d4f-4a6c-8e0b-1d3f5a7c9e2b");
  });

  it("opens the history's validations with no query", async () => {
    await expect(open({})).rejects.toThrow();
    expect(redirect).toHaveBeenCalledWith("/staff/history?tab=validations");
  });
});
