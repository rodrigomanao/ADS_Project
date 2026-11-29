"use client";

import { useRouter } from "next/navigation";

/** Signs out of this browser (FR-010) and returns to the home page. */
export default function SignOutButton() {
  const router = useRouter();

  async function signOut() {
    await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
    router.push("/");
    router.refresh();
  }

  return (
    <button type="button" className="btn btn--ghost" onClick={signOut}>
      Sign out
    </button>
  );
}
