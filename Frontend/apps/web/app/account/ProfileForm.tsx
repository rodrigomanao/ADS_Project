"use client";

import { useActionState } from "react";
import { updateName } from "./actions";
import type { ProfileState } from "./state";
import { MailIcon, UserIcon } from "../ui/icons";
import TextInput from "../ui/TextInput";

/** Profile form: the name is editable, the email is shown read-only (P-08). */
export default function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, formAction, pending] = useActionState(updateName, { name, saved: false } satisfies ProfileState);

  return (
    <form className="form" action={formAction} noValidate>
      {state.formError && (
        <p role="alert" className="notice notice--error">
          {state.formError}
        </p>
      )}
      {state.saved && (
        <p role="status" className="notice notice--success">
          Your changes were saved.
        </p>
      )}
      <div className="field">
        <label htmlFor="name">Name</label>
        <TextInput
          icon={<UserIcon />}
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          defaultValue={state.name}
          key={state.name}
          aria-invalid={state.nameError ? true : undefined}
          aria-describedby={state.nameError ? "name-error" : undefined}
        />
        {state.nameError && (
          <span id="name-error" className="field__error">
            {state.nameError}
          </span>
        )}
      </div>
      <div className="field">
        <label htmlFor="email">Email</label>
        <TextInput icon={<MailIcon />} id="email" name="email" type="email" value={email} readOnly />
        <span className="field__hint">Your email is your sign-in and cannot be changed.</span>
      </div>
      <button type="submit" className="btn btn--primary btn--block" disabled={pending} aria-busy={pending}>
        {pending && <span className="btn__spinner" aria-hidden="true" />}
        Save
      </button>
    </form>
  );
}
