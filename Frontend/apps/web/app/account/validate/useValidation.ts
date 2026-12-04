"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { ValidationRequest } from "../../../lib/validations-api";
import { validate } from "./actions";
import {
  clearPendingValidation,
  parsePendingValidation,
  readPendingValidation,
  storePendingValidation,
  type ValidationOutcome,
} from "./attempt";

const noUpdates = () => () => {};

export type ValidationSender = {
  /** The identifier the next new attempt carries. */
  requestId: string;
  busy: boolean;
  /** The last attempt sent from here and what came of it. */
  last: { request: ValidationRequest; outcome: ValidationOutcome } | null;
  /** An attempt left from a lost answer (here or before a reload), to be sent again unchanged. */
  pending: ValidationRequest | null;
  /** Single tickets accepted from here, no longer to be offered. */
  spent: ReadonlySet<string>;
  send: (request: ValidationRequest) => Promise<void>;
};

/**
 * Sends validations (007 FR-005). The attempt is stored in this tab before it is sent and removed once its decision
 * is known, so that a lost answer can be sent again unchanged and is never counted twice; a decided attempt gives a
 * new identifier, created on the server, for the next one. Shared by the validator page and the timetables.
 */
export function useValidation(accountId: string, firstRequestId: string): ValidationSender {
  const [requestId, setRequestId] = useState(firstRequestId);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<ValidationSender["last"]>(null);
  const [spent, setSpent] = useState<ReadonlySet<string>>(() => new Set());
  const stored = useSyncExternalStore(noUpdates, readPendingValidation, () => null);
  const pending = busy ? null : parsePendingValidation(stored, accountId);

  useEffect(() => {
    if (stored && !parsePendingValidation(stored, accountId)) clearPendingValidation();
  }, [stored, accountId]);

  async function send(request: ValidationRequest) {
    setBusy(true);
    setLast(null);
    storePendingValidation({ accountId, request });
    const outcome = await validate(request).catch((): ValidationOutcome => ({ kind: "unknown" }));
    if (outcome.kind === "decided" || outcome.kind === "invalid") {
      clearPendingValidation();
      setRequestId(outcome.nextRequestId);
    }
    if (outcome.kind === "decided" && outcome.decision.result === "ACCEPTED" && outcome.decision.ticketType === "SINGLE") {
      setSpent((set) => new Set(set).add(outcome.decision.ticketId));
    }
    setLast({ request, outcome });
    setBusy(false);
  }

  return { requestId, busy, last, pending, spent, send };
}
