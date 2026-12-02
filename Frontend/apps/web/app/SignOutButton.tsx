"use client";

import { useRouter } from "next/navigation";

/** Signs out of this browser (FR-010) and returns to the home page. Shown in the passenger and staff areas. */
export default function SignOutButton({ className = "btn btn--ghost" }: { className?: string }) {
  const router = useRouter();

  async function signOut() {
    await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
    router.push("/");
    router.refresh();
  }

  return (
    <button type="button" className={className} onClick={signOut}>
      Sign out
    </button>
  );
}
