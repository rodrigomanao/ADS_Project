import type { Metadata } from "next";
import SignOutButton from "../SignOutButton";

export const metadata: Metadata = {
  title: "Staff area — MetroIsJustABus",
};

/**
 * Landing page of the staff area (plan.md P-12). Minimal on purpose: 010 and the staff features fill it in.
 * Access by profile is enforced by `proxy.ts` (T024) and, for every operation, by the services (FR-007).
 */
export default function StaffPage() {
  return (
    <main>
      <h1>Staff area</h1>
      <SignOutButton />
    </main>
  );
}
