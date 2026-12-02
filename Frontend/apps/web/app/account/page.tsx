import type { Metadata } from "next";
import Link from "next/link";
import { callCoreAsUser, isNextRedirect } from "../../lib/session";
import PageIntro from "../ui/PageIntro";
import ProfileForm from "./ProfileForm";

export const metadata: Metadata = {
  title: "My account — MetroIsJustABus",
};

type Account = { id: string; name: string; email: string; profile: string; createdAt: string };

/**
 * Passenger profile (spec 005 US4; FR-009; P-08) and landing page of the passenger area (P-12).
 * Reads only the caller's own account (`GET /api/v1/accounts/me`, account id taken from the token by `core`).
 * Sign-out is in the header.
 */
export default async function AccountPage() {
  let account: Account | undefined;
  try {
    const { status, body } = await callCoreAsUser<Account>("/api/v1/accounts/me", { method: "GET" });
    if (status === 200 && body && "email" in body) account = body;
  } catch (error) {
    if (isNextRedirect(error)) throw error;
  }

  return (
    <>
      <PageIntro title="My account">{account ? `Hello, ${account.name}.` : "Your passenger profile."}</PageIntro>
      <section className="glass glass--card profile-card enter" style={{ ["--i" as string]: 2 }} aria-label="Profile">
        {account ? (
          <ProfileForm name={account.name} email={account.email} />
        ) : (
          <p role="alert" className="notice notice--error">
            We could not load your account. Please try again.
          </p>
        )}
      </section>
      <p className="account-links">
        <Link href="/account/tickets" className="btn btn--outline">
          My tickets
        </Link>
      </p>
    </>
  );
}
