"use client";

import Link from "next/link";
import { useEffect } from "react";
import { LostLine } from "./ui/LostLine";

type Props = { error: Error & { digest?: string }; reset: () => void };

/**
 * A page that failed while it was being shown (010, common states; RNF-03, RNF-18): the header and footer stay,
 * the page says so in plain words and offers to try again. The reference is the server's error digest, which
 * matches the server log; the error's message is never shown, as it may hold internal details.
 */
export default function PageError({ error, reset }: Props) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <>
      <header className="intro">
        <h1 className="title">Something went wrong</h1>
        <p className="lead">This page could not be shown just now. The rest of the site still works.</p>
      </header>
      <section className="glass glass--card state-card" role="alert">
        <LostLine colour="var(--line-blue)" />
        <p className="state-card__text">Try again in a moment. If it keeps happening, the service may be down for a while.</p>
        <div className="state-card__actions">
          <button type="button" className="btn btn--primary" onClick={reset}>
            Try again
          </button>
          <Link href="/" className="btn btn--outline">
            Go to the network map
          </Link>
        </div>
        {error.digest && <p className="state-card__reference">Reference: {error.digest}</p>}
      </section>
    </>
  );
}
