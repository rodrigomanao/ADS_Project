import Link from "next/link";
import PageIntro from "./ui/PageIntro";
import { LostLine } from "./ui/LostLine";

/** Any address the site does not have (010, common states; RNF-18). */
export default function NotFound() {
  return (
    <>
      <PageIntro title="This stop is not on the map">The page you asked for does not exist, or it has moved.</PageIntro>
      <section className="glass glass--card state-card enter" style={{ ["--i" as string]: 2 }}>
        <LostLine />
        <p className="state-card__text">Check the address, or carry on from one of these.</p>
        <div className="state-card__actions">
          <Link href="/" className="btn btn--primary">
            Go to the network map
          </Link>
          <Link href="/timetables" className="btn btn--outline">
            See the timetables
          </Link>
        </div>
      </section>
    </>
  );
}
