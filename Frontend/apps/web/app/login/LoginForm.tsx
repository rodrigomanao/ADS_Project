"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRightIcon, MailIcon } from "../ui/icons";
import PasswordInput from "../ui/PasswordInput";
import TextInput from "../ui/TextInput";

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
    <form className="form" onSubmit={onSubmit} noValidate>
      {error && (
        <p role="alert" className="notice notice--error">
          {error}
        </p>
      )}
      <div className="field">
        <label htmlFor="email">Email</label>
        <TextInput icon={<MailIcon />} id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <PasswordInput id="password" name="password" autoComplete="current-password" required />
      </div>
      <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending}>
        {pending ? <span className="btn__spinner" aria-hidden="true" /> : null}
        Sign in
        {pending ? null : <ArrowRightIcon />}
      </button>
      <p className="form__footer">
        No account yet? <Link href="/register">Create a passenger account</Link>
      </p>
    </form>
  );
}
