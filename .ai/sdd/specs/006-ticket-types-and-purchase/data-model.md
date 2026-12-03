# Data Model — Ticket Types and Purchase (006)

Schema `ticketing`, owned and written only by `ticketing` (TD-02). Migration `V2__tickets.sql`. Times are
timestamps with time zone. Nothing is deleted (FR-018; TD-06).

## `ticket_type`

| Column | Type | Rules |
|---|---|---|
| `code` | text, primary key | `SINGLE` or `PASS_24H` (FR-001) |
| `name` | text, required | 1 to 100 characters after trimming (P-10) |
| `price_cents` | integer, required | 1 to 100 000 (P-04, P-10) |
| `conditions` | text, required | 1 to 1000 characters after trimming |
| `on_sale` | boolean, required | FR-007 |
| `version` | integer, required | starts at 1, +1 on each change (P-07) |
| `updated_at` | timestamp, required | |

Validity and permitted trips follow from `code` and are not stored (Q-01, C-01).

Initial rows (fictitious prices accepted by the feature owner, O-01, 2026-12-02), both on sale:

| `code` | `name` | `price_cents` | `conditions` |
|---|---|---|---|
| `SINGLE` | Single ticket | 150 | One journey. Expires 30 days after purchase if unused. No transfers. |
| `PASS_24H` | 24-hour pass | 450 | Unlimited journeys for 24 hours from the first validation. |

## `ticket`

| Column | Type | Rules |
|---|---|---|
| `id` | UUID, primary key | |
| `account_id` | UUID, required | `sub` of the buyer's token; indexed with `purchased_at` |
| `purchase_request_id` | UUID, required | unique with `account_id` (FR-005) |
| `type_code` | text, required | references `ticket_type` |
| `type_name`, `conditions` | text, required | as at purchase (C-02) |
| `price_paid_cents` | integer, required | price at purchase (TD-03) |
| `status` | text, required | `ACTIVE` or `USED` (P-06) |
| `purchased_at` | timestamp, required | set by the server |
| `expires_at` | timestamp, optional | `SINGLE`: purchase + 720 hours; `PASS_24H`: empty until 007 sets it |

`account_id` has no foreign key: accounts belong to `core` (TD-02).

## `ticket_state_change`

| Column | Type | Rules |
|---|---|---|
| `id` | bigint identity, primary key | |
| `ticket_id` | UUID, required | references `ticket` |
| `status` | text, required | `ACTIVE` or `USED` |
| `changed_at` | timestamp, required | |

A purchase writes one `ACTIVE` row. 007 writes `USED`.

## State shown

```text
ACTIVE --(used up, 007)--> USED
ACTIVE --(now >= expires_at)--> EXPIRED   (computed, not stored)
```

`USED` wins over the expiry time. A pass with no `expires_at` stays `ACTIVE` (C-03). A pass is
`EXPIRED` after the 24 hours that 007 writes in `expires_at` (A-06, O-03).

## Event

One row in 008's `outbox_event` per purchase, in the same transaction
([contracts/ticket-purchased.md](contracts/ticket-purchased.md)).
