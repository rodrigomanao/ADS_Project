/** What the profile form shows after a save attempt (FR-009, P-08: only the name is editable). */
export type ProfileState = {
  name: string;
  nameError?: string;
  formError?: string;
  saved: boolean;
};
