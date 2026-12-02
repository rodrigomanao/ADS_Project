import type { StaffTicketType, TicketTypeCode } from "../../../lib/tickets-api";

export type TypeField = "name" | "priceCents" | "conditions";

/** What the form of one ticket type shows (006 US3). `values` are the texts in the fields. */
export type TypeFormState = {
  code: TicketTypeCode;
  /** The name as it is stored; it names the form. */
  storedName: string;
  version: number;
  values: { name: string; price: string; conditions: string; onSale: boolean };
  fieldErrors: Partial<Record<TypeField, string>>;
  outcome?: "saved" | "changed" | "unknown" | "signed-out" | "refused";
  /** Changes with every answer, so that the fields show `values` again. */
  revision: number;
};

export function stateOf(type: StaffTicketType, revision = 0): TypeFormState {
  return {
    code: type.code,
    storedName: type.name,
    version: type.version,
    values: {
      name: type.name,
      price: (type.priceCents / 100).toFixed(2),
      conditions: type.conditions,
      onSale: type.onSale,
    },
    fieldErrors: {},
    revision,
  };
}
