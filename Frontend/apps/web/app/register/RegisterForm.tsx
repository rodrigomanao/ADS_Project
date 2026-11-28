"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerPassenger } from "./actions";
import { initialRegistrationState, type RegistrationField } from "./state";

const LABELS: Record<RegistrationField, string> = {
  name: "Name",
  email: "Email",
  password: "Password",
};

export default function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerPassenger, initialRegistrationState);

  function field(name: RegistrationField, type: string, autoComplete: string) {
    const error = state.fieldErrors[name];
    const errorId = `${name}-error`;
    const defaultValue = name === "password" ? undefined : state.values[name];
    return (
      <p>
        <label htmlFor={name}>{LABELS[name]}</label>
        <br />
        <input
          id={name}
          name={name}
          type={type}
          autoComplete={autoComplete}
          defaultValue={defaultValue}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        {error && (
          <>
            <br />
            <span id={errorId}>{error}</span>
          </>
        )}
      </p>
    );
  }

  return (
    <form action={formAction} noValidate>
      {state.formError && <p role="alert">{state.formError}</p>}
      {field("name", "text", "name")}
      {field("email", "email", "email")}
      {field("password", "password", "new-password")}
      <button type="submit" disabled={pending}>
        Create account
      </button>
      <p>
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </form>
  );
}
