"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

/** Sign-in form shared by passengers and staff (A-04). Calls this app's session route, never `core`. */
export default function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const body = (await response.json().catch(() => ({}))) as { redirectTo?: string; message?: string };
      if (response.ok && body.redirectTo) {
        router.push(body.redirectTo);
        router.refresh();
        return;
      }
      setError(body.message ?? "Sign-in is not available right now. Please try again.");
    } catch {
      setError("Sign-in is not available right now. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      {error && <p role="alert">{error}</p>}
      <p>
        <label htmlFor="email">Email</label>
        <br />
        <input id="email" name="email" type="email" autoComplete="email" />
      </p>
      <p>
        <label htmlFor="password">Password</label>
        <br />
        <input id="password" name="password" type="password" autoComplete="current-password" />
      </p>
      <button type="submit" disabled={pending}>
        Sign in
      </button>
      <p>
        No account yet? <Link href="/register">Create a passenger account</Link>
      </p>
    </form>
  );
}
