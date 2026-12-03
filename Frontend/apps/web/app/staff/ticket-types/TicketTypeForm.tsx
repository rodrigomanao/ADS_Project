"use client";

import { useActionState } from "react";
import { TRIPS_TEXT, VALIDITY_TEXT, type StaffTicketType } from "../../../lib/tickets-api";
import { CheckIcon } from "../../ui/icons";
import { saveTicketType } from "./actions";
import { stateOf, type TypeField } from "./state";

const MESSAGES = {
  changed: "This ticket type was changed by someone else. Nothing was saved. Check the current values and save again.",
  unknown: "We could not confirm whether your changes were saved. Reload the page to see the current values.",
  refused: "Your changes were refused. Nothing was saved.",
} as const;

/**
 * Form of one ticket type: name, price, conditions and sale status; the validity is only shown (C-01). The sale
 * status is a switch in the header, next to the stored name, so a type that is off sale reads as such at a glance.
 */
export default function TicketTypeForm({ type }: { type: StaffTicketType }) {
  const [state, formAction, pending] = useActionState(saveTicketType, stateOf(type));
  const id = (field: string) => `${type.code}-${field}`;

  function described(field: TypeField) {
    const error = state.fieldErrors[field];
    return { "aria-invalid": error ? true : undefined, "aria-describedby": error ? id(`${field}-error`) : undefined };
  }

  function error(field: TypeField) {
    const message = state.fieldErrors[field];
    return (
      message && (
        <span id={id(`${field}-error`)} className="field__error">
          {message}
        </span>
      )
    );
  }

  return (
    <form className="form type-form" data-kind={type.code} action={formAction} aria-label={state.storedName} noValidate>
      <header className="type-form__head">
        <h2 className="type-form__title">
          <span className="shop-option__dash" aria-hidden="true" />
          {state.storedName}
        </h2>
        <label className="switch">
          <input
            key={`sale-${state.revision}`}
            type="checkbox"
            name="onSale"
            className="switch__input"
            defaultChecked={state.values.onSale}
          />
          <span className="switch__track" aria-hidden="true" />
          On sale
        </label>
      </header>
      {state.outcome === "saved" && (
        <p role="status" className="notice notice--success">
          Your changes were saved.
        </p>
      )}
      {state.outcome === "signed-out" && (
        <p role="alert" className="notice notice--error">
          <span>
            Your session has ended. {/* Not a Link: the address is a route that clears the cookie. */}
            <a href="/api/session/expired">Sign in again</a> to save.
          </span>
        </p>
      )}
      {(state.outcome === "changed" || state.outcome === "unknown" || state.outcome === "refused") && (
        <p role="alert" className="notice notice--error">
          {MESSAGES[state.outcome]}
        </p>
      )}
      <div className="field">
        <label htmlFor={id("name")}>Name</label>
        <input
          key={`name-${state.revision}`}
          id={id("name")}
          name="name"
          className="input input--plain"
          defaultValue={state.values.name}
          {...described("name")}
        />
        {error("name")}
      </div>
      <div className="field">
        <label htmlFor={id("price")}>Price (€)</label>
        <div className="input-wrap">
          <input
            key={`price-${state.revision}`}
            id={id("price")}
            name="price"
            inputMode="decimal"
            className="input input--plain input--suffixed"
            defaultValue={state.values.price}
            {...described("priceCents")}
          />
          <span className="input-suffix" aria-hidden="true">
            €
          </span>
        </div>
        {error("priceCents")}
      </div>
      <div className="field">
        <label htmlFor={id("conditions")}>Conditions</label>
        <textarea
          key={`conditions-${state.revision}`}
          id={id("conditions")}
          name="conditions"
          className="input input--plain"
          defaultValue={state.values.conditions}
          {...described("conditions")}
        />
        {error("conditions")}
      </div>
      <p className="field__hint">
        Fixed rules: {TRIPS_TEXT[type.permittedTrips].toLowerCase()}, {VALIDITY_TEXT[type.validity]}. Tickets already
        bought do not change.
      </p>
      <button type="submit" className="btn btn--primary btn--block save-button" disabled={pending} aria-busy={pending}>
        {pending && <span className="btn__spinner" aria-hidden="true" />}
        Save
        {state.outcome === "saved" && !pending && (
          <span key={state.revision} className="save-button__tick is-shown" aria-hidden="true">
            <CheckIcon />
          </span>
        )}
      </button>
    </form>
  );
}
