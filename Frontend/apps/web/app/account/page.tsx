import type { Metadata } from "next";
import SignOutButton from "../SignOutButton";

export const metadata: Metadata = {
  title: "My account — MetroIsJustABus",
};

/**
 * Landing page of the passenger area (plan.md P-12). Placeholder until T027 adds the profile
 * (name editable, email read-only).
 */
export default function AccountPage() {
  return (
    <main>
      <h1>My account</h1>
      <SignOutButton />
    </main>
  );
}
