"use server";

import { revalidatePath } from "next/cache";
import { callCoreAsUser, isNextRedirect, type ApiError } from "../../lib/session";
import type { ProfileState } from "./state";

type Account = { id: string; name: string; email: string; profile: string; createdAt: string };

/**
 * Changes the signed-in passenger's name through `core` (`PATCH /api/v1/accounts/me`). Validation stays in
 * `core`; a `401` sends the user to sign in again (inside `callCoreAsUser`).
 */
export async function updateName(_previous: ProfileState, formData: FormData): Promise<ProfileState> {
  const name = String(formData.get("name") ?? "");
  let status: number;
  let body: Account | ApiError | undefined;
  try {
    ({ status, body } = await callCoreAsUser<Account>("/api/v1/accounts/me", {
      method: "PATCH",
      body: { name },
    }));
  } catch (error) {
    if (isNextRedirect(error)) throw error;
    return { name, saved: false, formError: "We could not save your changes. Please try again." };
  }

  if (status === 200 && body && "name" in body) {
    // The header greets by this name (read from `core` on each render): draw it again with the new one.
    revalidatePath("/", "layout");
    return { name: body.name, saved: true };
  }
  const error = body as ApiError | undefined;
  const nameError = status === 400 ? error?.fieldErrors?.find((entry) => entry.field === "name")?.message : undefined;
  if (nameError) return { name, saved: false, nameError };
  return { name, saved: false, formError: "We could not save your changes. Please try again." };
}
