import type { CSSProperties } from "react";
import Link from "next/link";
import { getLines } from "../lib/core-api";
import { signedInUser } from "../lib/session";
import { HomePageContent } from "./HomePageContent";
import NetworkMapSection from "./NetworkMapSection";
import { ArrowRightIcon } from "./ui/icons";
import { RisingTitle } from "./ui/PageIntro";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [result, user] = await Promise.all([getLines(), signedInUser()]);

  return (
    <>
      <section className="hero">
        <p className="eyebrow enter">Urban bus network</p>
        <RisingTitle text="MetroIsJustABus" className="title title--hero" />
        <p className="lead enter" style={{ "--i": 2 } as CSSProperties}>
          Urban bus network information for passengers.
        </p>
        {user ? (
          // Signed in: a greeting instead of the sign-up and sign-in buttons.
          <div className="hero__hello enter" style={{ "--i": 3 } as CSSProperties}>
            <p className="hero__hello-text">{user.name ? `Hello, ${user.name}.` : "Hello again."}</p>
          </div>
        ) : (
          <div className="hero__actions enter" style={{ "--i": 3 } as CSSProperties}>
            <Link href="/register" className="btn btn--primary btn--lg">
              Create a passenger account
              <ArrowRightIcon />
            </Link>
            <Link href="/login" className="btn btn--outline btn--lg">
              Sign in
            </Link>
          </div>
        )}
      </section>
      <NetworkMapSection />
      <HomePageContent result={result} />
    </>
  );
}
