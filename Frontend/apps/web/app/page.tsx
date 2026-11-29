import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "./ui/icons";
import { RisingTitle } from "./ui/PageIntro";

export default function HomePage() {
  return (
    <section className="hero">
      <p className="eyebrow enter">Urban bus network</p>
      <RisingTitle text="MetroIsJustABus" className="title title--hero" />
      <p className="lead enter" style={{ "--i": 2 } as CSSProperties}>
        Urban bus network information for passengers.
      </p>
      <div className="hero__actions enter" style={{ "--i": 3 } as CSSProperties}>
        <Link href="/register" className="btn btn--primary btn--lg">
          Create a passenger account
          <ArrowRightIcon />
        </Link>
        <Link href="/login" className="btn btn--outline btn--lg">
          Sign in
        </Link>
      </div>
    </section>
  );
}
