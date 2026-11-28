"use client";

import { useActionState } from "react";
import { updateName } from "./actions";
import type { ProfileState } from "./state";

/** Profile form: the name is editable, the email is shown read-only (P-08). */
export default function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, formAction, pending] = useActionState(updateName, { name, saved: false } satisfies ProfileState);

  return (
    <form action={formAction} noValidate>
      {state.formError && <p role="alert">{state.formError}</p>}
      {state.saved && <p role="status">Your changes were saved.</p>}
      <p>
        <label htmlFor="name">Name</label>
        <br />
        <input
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
          <>
            <br />
            <span id="name-error">{state.nameError}</span>
          </>
        )}
      </p>
      <p>
        <label htmlFor="email">Email</label>
        <br />
        <input id="email" name="email" type="email" value={email} readOnly />
      </p>
      <button type="submit" disabled={pending}>
        Save
      </button>
    </form>
  );
}
