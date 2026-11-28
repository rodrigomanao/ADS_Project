/** Fields of the registration form (FR-001, C-01). */
export type RegistrationField = "name" | "email" | "password";

/** What the form shows after a failed attempt. The password is never sent back to the browser. */
export type RegistrationState = {
  fieldErrors: Partial<Record<RegistrationField, string>>;
  formError?: string;
  values: { name: string; email: string };
};

export const initialRegistrationState: RegistrationState = {
  fieldErrors: {},
  values: { name: "", email: "" },
};
