"use client";

import Link from "next/link";
import { useActionState, type ReactNode } from "react";
import { ArrowRightIcon, MailIcon, UserIcon } from "../ui/icons";
import PasswordInput from "../ui/PasswordInput";
import TextInput from "../ui/TextInput";
import { registerPassenger } from "./actions";
import { initialRegistrationState, type RegistrationField } from "./state";

const LABELS: Record<RegistrationField, string> = {
  name: "Name",
  email: "Email",
  password: "Password",
};

/** Shown under a field while it has no error. Must match `core`'s rules (contracts/accounts-api.yaml). */
const HINTS: Partial<Record<RegistrationField, string>> = {
  password: "8 to 72 characters.",
};

const ICONS: Partial<Record<RegistrationField, ReactNode>> = {
  name: <UserIcon />,
  email: <MailIcon />,
};

export default function RegisterForm() {
  const [state, formAction, pending] = useActionState(registerPassenger, initialRegistrationState);

  function field(name: RegistrationField, type: string, autoComplete: string) {
    const error = state.fieldErrors[name];
    const errorId = `${name}-error`;
    const hint = HINTS[name];
    const hintId = `${name}-hint`;
    const common = {
      id: name,
      name,
      autoComplete,
      required: true,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? errorId : hint ? hintId : undefined,
    } as const;
    return (
      <div className="field">
        <label htmlFor={name}>{LABELS[name]}</label>
        {name === "password" ? (
          <PasswordInput {...common} />
        ) : (
          <TextInput {...common} icon={ICONS[name]} type={type} defaultValue={state.values[name]} />
        )}
        {error ? (
          <span id={errorId} className="field__error">
            {error}
          </span>
        ) : (
          hint && (
            <span id={hintId} className="field__hint">
              {hint}
            </span>
          )
        )}
      </div>
    );
  }

  return (
    <form className="form" action={formAction} noValidate>
      {state.formError && (
        <p role="alert" className="notice notice--error">
          {state.formError}
        </p>
      )}
      {field("name", "text", "name")}
      {field("email", "email", "email")}
      {field("password", "password", "new-password")}
      <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending}>
        {pending ? <span className="btn__spinner" aria-hidden="true" /> : null}
        Create account
        {pending ? null : <ArrowRightIcon />}
      </button>
      <p className="form__footer">
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </form>
  );
}
