// T014 — registration form (FR-001, FR-002; spec 005 US1).
import { fireEvent, render, screen } from "@testing-library/react";
import RegisterPage from "../app/register/page";

const redirect = vi.fn();
vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirect(url),
}));

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function fillAndSubmit(name: string, email: string, password: string) {
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: name } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
}

describe("Registration page", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    redirect.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends name, email and password to core's registration operation", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(201, {
        id: "0b6f5c1e-0000-4000-8000-000000000001",
        name: "Ana Silva",
        email: "ana@example.test",
        profile: "PASSENGER",
        createdAt: "2026-11-28T10:00:00Z",
      }),
    );
    render(<RegisterPage />);

    fillAndSubmit("Ana Silva", "ana@example.test", "correct-horse-1");

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/accounts$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "Ana Silva",
      email: "ana@example.test",
      password: "correct-horse-1",
    });
  });

  it("shows each field error from a 400 next to its field", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(400, {
        code: "VALIDATION_FAILED",
        message: "Some fields are invalid.",
        correlationId: "c-1",
        fieldErrors: [
          { field: "name", message: "Name is required." },
          { field: "email", message: "Email is not valid." },
          { field: "password", message: "Password must have 8 to 72 characters." },
        ],
      }),
    );
    render(<RegisterPage />);

    fillAndSubmit(" ", "not-an-email", "short");

    expect(await screen.findByText("Name is required.")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Name is required.");
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Email is not valid.");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription(
      "Password must have 8 to 72 characters.",
    );
    expect(redirect).not.toHaveBeenCalled();
  });

  it("says the email is already registered on a 409", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(409, {
        code: "EMAIL_ALREADY_REGISTERED",
        message: "An account with this email already exists.",
        correlationId: "c-2",
      }),
    );
    render(<RegisterPage />);

    fillAndSubmit("Ana Silva", "Ana@Example.test", "correct-horse-1");

    expect(await screen.findByRole("alert")).toHaveTextContent(/email is already registered/i);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("leads to the sign-in page after a successful registration", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(201, {
        id: "0b6f5c1e-0000-4000-8000-000000000001",
        name: "Ana Silva",
        email: "ana@example.test",
        profile: "PASSENGER",
        createdAt: "2026-11-28T10:00:00Z",
      }),
    );
    render(<RegisterPage />);

    fillAndSubmit("Ana Silva", "ana@example.test", "correct-horse-1");

    await vi.waitFor(() => expect(redirect).toHaveBeenCalledWith("/login?registered=1"));
  });

  it("shows a general message when core cannot be reached", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    render(<RegisterPage />);

    fillAndSubmit("Ana Silva", "ana@example.test", "correct-horse-1");

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not create the account/i);
    expect(redirect).not.toHaveBeenCalled();
  });
});
