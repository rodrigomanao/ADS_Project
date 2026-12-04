import Link from "next/link";
import { REASON_TEXT, type ValidationDecision } from "../../../lib/validations-api";
import type { ValidationOutcome } from "./attempt";

export const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Lisbon",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** What came of a validation, in words (FR-002). */
export function OutcomeNotice({ outcome }: { outcome: ValidationOutcome }) {
  switch (outcome.kind) {
    case "decided":
      return <Decision decision={outcome.decision} />;
    case "invalid":
      return (
        <p role="alert" className="notice notice--error">
          This validation could not be sent. Please check your choices and try again.
        </p>
      );
    case "signed-out":
      return (
        <p role="alert" className="notice notice--error">
          Your session has ended. <Link href="/login">Sign in again</Link> to validate.
        </p>
      );
    case "unknown":
      return (
        <p role="alert" className="notice notice--error">
          We could not get an answer. Send the same validation again; it will not be counted twice.
        </p>
      );
  }
}

function Decision({ decision }: { decision: ValidationDecision }) {
  if (decision.result === "ACCEPTED") {
    return (
      <div role="status" className="notice notice--success validator__decision" data-result="ACCEPTED">
        <strong>Ticket validated. Have a good trip.</strong>
        {decision.ticketExpiresAt && <span> Your pass is valid until {TIME.format(new Date(decision.ticketExpiresAt))}.</span>}
      </div>
    );
  }
  return (
    <div role="alert" className="notice notice--error validator__decision" data-result="REFUSED">
      <strong>Ticket not validated.</strong> <span>{decision.reason ? REASON_TEXT[decision.reason] : ""}</span>
    </div>
  );
}
