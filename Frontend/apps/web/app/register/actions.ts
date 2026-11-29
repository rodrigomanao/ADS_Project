"use server";

import { redirect } from "next/navigation";
import { callCore, type ApiError } from "../../lib/session";
import type { RegistrationField, RegistrationState } from "./state";

const FIELDS: readonly RegistrationField[] = ["name", "email", "password"];

function isField(field: string): field is RegistrationField {
  return (FIELDS as readonly string[]).includes(field);
}

/**
 * Registers a passenger through `core` (`POST /api/v1/accounts`, contracts/accounts-api.yaml).
 * Validation stays in `core` (conventions.md); this action only maps its answer to the form.
 */
export async function registerPassenger(
  _previous: RegistrationState,
  formData: FormData,
): Promise<RegistrationState> {
  const name = String(formData.get("name") ?? "");
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const values = { name, email };

  let status: number;
  let body: unknown;
  try {
    ({ status, body } = await callCore("/api/v1/accounts", {
      method: "POST",
      body: { name, email, password },
    }));
  } catch {
    return { fieldErrors: {}, values, formError: "We could not create the account. Please try again." };
  }

  if (status === 201) {
    redirect("/login?registered=1");
  }
  if (status === 409) {
    return {
      fieldErrors: {},
      values,
      formError: "This email is already registered. Sign in, or use another email.",
    };
  }
  const error = body as ApiError | undefined;
  if (status === 400 && error?.fieldErrors?.length) {
    const fieldErrors: RegistrationState["fieldErrors"] = {};
    for (const { field, message } of error.fieldErrors) {
      if (isField(field) && !fieldErrors[field]) {
        fieldErrors[field] = message;
      }
    }
    return { fieldErrors, values, formError: undefined };
  }
  return { fieldErrors: {}, values, formError: "We could not create the account. Please try again." };
}
