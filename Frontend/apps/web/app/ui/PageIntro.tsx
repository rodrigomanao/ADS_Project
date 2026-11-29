import { Fragment, type CSSProperties, type ReactNode } from "react";

/**
 * A title that rises once on load, word by word, each word out of its own mask (a single camel-case word
 * such as "MetroIsJustABus" rises by its parts, with no spaces added). Whole words keep the font's kerning.
 * Screen readers get the title once, from `aria-label`.
 */
export function RisingTitle({ text, className = "title" }: { text: string; className?: string }) {
  const words = text.split(" ");
  const byPart = words.length === 1;
  let index = 0;
  return (
    <h1 className={className} aria-label={text}>
      <span aria-hidden="true">
        {words.map((word, wordIndex) => (
          <Fragment key={`${word}-${wordIndex}`}>
            <span className="rise">
              {(byPart ? (word.match(/[A-Z][a-z]*|[^A-Z]+/g) ?? [word]) : [word]).map((part, partIndex) => (
                <span key={partIndex} className="rise__part" style={{ "--n": index++ } as CSSProperties}>
                  {part}
                </span>
              ))}
            </span>
            {wordIndex < words.length - 1 ? " " : null}
          </Fragment>
        ))}
      </span>
    </h1>
  );
}

/** The page's title and lead. */
export default function PageIntro({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="intro">
      <RisingTitle text={title} />
      {children && (
        <p className="lead enter" style={{ "--i": 1 } as CSSProperties}>
          {children}
        </p>
      )}
    </header>
  );
}
