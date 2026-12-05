"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { callCore, readSession, SESSION_COOKIE, sessionCookieOptions, type ApiError, type Profile } from "../../lib/session";
import type { RegistrationField, RegistrationState } from "./state";

const FIELDS: readonly RegistrationField[] = ["name", "email", "password"];

function isField(field: string): field is RegistrationField {
  return (FIELDS as readonly string[]).includes(field);
}

type LoginResponse = { accessToken: string; tokenType: string; expiresIn: number; profile: Profile };

/**
 * Signs the new passenger in with the details they just registered with (`POST /api/v1/auth/login`, as the sign-in
 * route does) and keeps the token in the session cookie. `false` when it did not work: the passenger then signs in
 * by hand, as before.
 */
async function signIn(email: string, password: string): Promise<boolean> {
  try {
    const { status, body } = await callCore<LoginResponse>("/api/v1/auth/login", { method: "POST", body: { email, password } });
    if (status !== 200 || !body || !("accessToken" in body) || !readSession(body.accessToken)) return false;
    const secure = (await headers()).get("x-forwarded-proto") === "https";
    (await cookies()).set(SESSION_COOKIE, body.accessToken, sessionCookieOptions(body.expiresIn, secure));
    return true;
  } catch {
    return false;
  }
}

/**
 * Registers a passenger through `core` (`POST /api/v1/accounts`, contracts/accounts-api.yaml), then signs them in and
 * opens their account (2026-12-05, @rodrigomanao: a new passenger is signed in at once). If signing in does not work,
 * the sign-in page says the account was created, as before. Validation stays in `core` (conventions.md); this action
 * only maps its answer to the form.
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
    redirect((await signIn(email, password)) ? "/account?welcome=1" : "/login?registered=1");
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
