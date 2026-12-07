import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { countUnread } from "../../lib/notifications-api";
import { callCoreAsUser, isNextRedirect, SESSION_COOKIE } from "../../lib/session";
import { formatPrice, listOwnTickets, type Ticket, type TicketsResult } from "../../lib/tickets-api";
import SignOutButton from "../SignOutButton";
import PageIntro from "../ui/PageIntro";
import { UnreadNumber } from "./notifications/UnreadNumber";
import ProfileForm from "./ProfileForm";

export const metadata: Metadata = {
  title: "My account — MetroIsJustABus",
};

type Account = { id: string; name: string; email: string; profile: string; createdAt: string };

/** How many of the newest tickets the account page shows; all of them are on /account/tickets. */
const RECENT = 3;

const STATUS = { ACTIVE: "Active", USED: "Used", EXPIRED: "Expired" } as const;

/** Dates are shown in Portugal's local time (conventions.md). */
const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", day: "numeric", month: "short", year: "numeric" });

/**
 * Passenger profile (spec 005 US4; FR-009; P-08) and landing page of the passenger area (P-12): the profile on the
 * left and, on the right, the newest tickets (006 US2) with a way to all of them and to buy more, and under them
 * the way to notifications and what the passenger follows (009). Reads only the
 * caller's own account (`GET /api/v1/accounts/me`) and tickets. Signing out is here, under the profile.
 */
type Props = { searchParams?: Promise<{ welcome?: string }> };

export default async function AccountPage({ searchParams }: Props = {}) {
  // Just registered and signed in (2026-12-05): the account says so once.
  const welcome = (await searchParams)?.welcome === "1";
  let account: Account | undefined;
  try {
    const { status, body } = await callCoreAsUser<Account>("/api/v1/accounts/me", { method: "GET" });
    if (status === 200 && body && "email" in body) account = body;
  } catch (error) {
    if (isNextRedirect(error)) throw error;
  }
  // After the account, so a failing ticket service never stops the profile from showing.
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const tickets: TicketsResult<Ticket[]> = token ? await listOwnTickets(token) : { kind: "unavailable" };
  // Not awaited: the number comes after the page, so a slow `notification` never holds it (009 P-10).
  const unread = token ? countUnread(token) : null;

  return (
    <>
      <PageIntro title="My account">{account ? `Hello, ${account.name}.` : "Your passenger profile."}</PageIntro>
      {welcome && (
        <p role="status" className="notice notice--success account-welcome enter" style={{ "--i": 1 } as CSSProperties}>
          Your account is ready and you are signed in. Buy a ticket or follow the lines you use.
        </p>
      )}
      <div className="account-layout">
        <section className="glass glass--card profile-card enter" style={{ "--i": 2 } as CSSProperties} aria-label="Profile">
          <h2 className="account-panel__title">Your details</h2>
          {account ? (
            <ProfileForm name={account.name} email={account.email} />
          ) : (
            <p role="alert" className="notice notice--error">
              We could not load your account. Please try again.
            </p>
          )}
          {/* Signing out lives here, in the user's own area, not in the header. */}
          <div className="account-signout">
            <span>{account ? `Signed in as ${account.email}` : "Signed in on this browser"}</span>
            <SignOutButton className="btn btn--outline" />
          </div>
        </section>

        {/* The right column (2026-12-04, @rodrigomanao): the newest tickets, compact, and service changes under them. */}
        <div className="account-side">
        <section
          className="glass glass--card account-tickets enter"
          style={{ "--i": 3 } as CSSProperties}
          aria-labelledby="account-tickets-title"
        >
          <header className="account-tickets__head">
            <h2 id="account-tickets-title" className="account-panel__title">
              My tickets
            </h2>
            {tickets.kind === "success" && tickets.data.length > 0 && (
              <span className="account-tickets__count">
                {tickets.data.filter((ticket) => ticket.status === "ACTIVE").length} active
              </span>
            )}
          </header>
          {tickets.kind !== "success" ? (
            <p className="account-tickets__empty">Your tickets are temporarily unavailable.</p>
          ) : tickets.data.length === 0 ? (
            <p className="account-tickets__empty">You have no tickets yet.</p>
          ) : (
            <ul className="account-tickets__list">
              {tickets.data.slice(0, RECENT).map((ticket) => (
                <li key={ticket.id} className="account-ticket" data-kind={ticket.ticketType} data-status={ticket.status}>
                  <span className="shop-option__dash" aria-hidden="true" />
                  <span className="account-ticket__main">
                    <span className="account-ticket__name">{ticket.name}</span>
                    <span className="account-ticket__when">Bought {DAY.format(new Date(ticket.purchasedAt))}</span>
                  </span>
                  <span className="account-ticket__side">
                    <span className="owned__status">{STATUS[ticket.status]}</span>
                    <span className="account-ticket__price">{formatPrice(ticket.pricePaidCents)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <footer className="account-tickets__actions">
            <Link href="/account/tickets" className="btn btn--outline">
              See all my tickets
            </Link>
            <Link href="/tickets" className="btn btn--ghost">
              Buy tickets
            </Link>
            <Link href="/account/history" className="btn btn--ghost">
              My history
            </Link>
          </footer>
        </section>

        <section
          className="glass glass--card account-follows enter"
          style={{ "--i": 4 } as CSSProperties}
          aria-labelledby="account-follows-title"
        >
          <div>
            <h2 id="account-follows-title" className="account-panel__title">
              Service changes
            </h2>
            <p className="account-follows__hint">Follow lines, stops and trips to hear about delays and other changes.</p>
          </div>
          <div className="account-follows__links">
            <Link href="/account/notifications" className="btn btn--outline">
              Notifications
              {unread && (
                <Suspense fallback={null}>
                  {" "}
                  <UnreadNumber answer={unread} />
                </Suspense>
              )}
            </Link>
            <Link href="/account/subscriptions" className="btn btn--outline">
              What I follow
            </Link>
          </div>
        </section>
        </div>
      </div>
    </>
  );
}
