"use server";

import { cookies } from "next/headers";
import { SESSION_COOKIE, readSession } from "../../../lib/session";
import { isTicketTypeCode, listAllTypes, parsePrice, updateTicketType } from "../../../lib/tickets-api";
import { stateOf, type TypeField, type TypeFormState } from "./state";

function isField(field: string): field is TypeField {
  return field === "name" || field === "priceCents" || field === "conditions";
}

/**
 * Saves one ticket type (006 FR-012 to FR-015). `ticketing` validates and authorizes; only the reading of the price
 * typed in euros happens here (P-04).
 */
export async function saveTicketType(previous: TypeFormState, form: FormData): Promise<TypeFormState> {
  const values = {
    name: String(form.get("name") ?? ""),
    price: String(form.get("price") ?? ""),
    conditions: String(form.get("conditions") ?? ""),
    onSale: form.get("onSale") !== null,
  };
  const next: TypeFormState = { ...previous, values, fieldErrors: {}, outcome: undefined, revision: previous.revision + 1 };

  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !readSession(token)) return { ...next, outcome: "signed-out" };
  if (!isTicketTypeCode(previous.code)) return { ...next, outcome: "refused" };
  const priceCents = parsePrice(values.price);
  if (priceCents === null) {
    return { ...next, fieldErrors: { priceCents: "Write a price in euros with at most two decimal places, for example 1.50." } };
  }

  const { name, conditions, onSale } = values;
  const update = { name, priceCents, conditions, onSale, version: previous.version };
  const result = await updateTicketType(token, previous.code, update);
  switch (result.kind) {
    case "success":
      return { ...stateOf(result.data, next.revision), outcome: "saved" };
    case "unauthenticated":
    case "forbidden":
      return { ...next, outcome: "signed-out" };
    case "unavailable":
      return { ...next, outcome: "unknown" };
    case "refused": {
      if (result.code === "TICKET_TYPE_CHANGED") {
        const types = await listAllTypes(token);
        const current = types.kind === "success" ? types.data.find((type) => type.code === previous.code) : undefined;
        return { ...(current ? stateOf(current, next.revision) : next), outcome: "changed" };
      }
      const fieldErrors: TypeFormState["fieldErrors"] = {};
      for (const { field, message } of result.fieldErrors ?? []) {
        if (isField(field)) fieldErrors[field] ??= message;
      }
      return Object.keys(fieldErrors).length > 0 ? { ...next, fieldErrors } : { ...next, outcome: "refused" };
    }
  }
}
