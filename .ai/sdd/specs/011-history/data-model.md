# Data Model — History (011)

No new table and no migration (research H-01). This feature reads the tables below, owned and written by the feature
named, and returns the views described here. Nothing is written or deleted (FR-013, FR-016).

## Tables read

| Schema | Table | Owner | Used for |
|---|---|---|---|
| `ticketing` | `validation_attempt` | 007 | FR-001 to FR-005, FR-011 |
| `ticketing` | `ticket`, `ticket_state_change` | 006 (007 writes `USED`) | FR-005, FR-010 |
| `core` | `disruption`, `disruption_stop` | 004 | FR-006 |
| `core` | `timetable_version`, `scheduled_trip`, `scheduled_stop_time` | 003 | FR-009 |
| `notification` | `processed_change`, `schedule_change`, `notification` | 009 | FR-008, FR-012 |
| `notification` | `subscription` | 009 | FR-007 |

## Views returned

### ValidationRecord (`ticketing`)

The existing `ValidationDecision` of 007 (attempt id, time, ticket, ticket type, line, direction, trip, stop, service
day, result, reason). For a passenger (FR-011), the same fields; `countsAsUse` is `true` only when `ACCEPTED`.

### ValidationHistoryPage (`ticketing`, staff)

`from`, `to`, `accepted`, `refused` (totals of the whole filter), `records` (at most 50, newest first), `before`
(cursor of the next page, empty on the last).

Filter: `from` ≤ `to`, `to − from` ≤ 30 days (31 service days), optional `lineId`, `tripId`, `ticketId`, `result`.

### TicketHistory (`ticketing`)

| Field | Source |
|---|---|
| `id`, `ticketType`, `name`, `pricePaidCents`, `purchasedAt`, `expiresAt` | `ticket` |
| `status` | current state, rule of 006 (`USED`; else `EXPIRED` if `expires_at` ≤ now; else `ACTIVE`) |
| `stateChanges[]`: `status`, `at`, `derived` | `ticket_state_change` ordered by `changed_at`; plus `EXPIRED` at `expires_at`, `derived: true`, when now ≥ `expires_at` and not `USED` (H-06) |
| `validations[]` | staff view only (FR-005): attempts naming the ticket, oldest first |

### DisruptionRecord (`core`)

The existing `DisruptionResponse` of 004 (type, scope, line, trip, service day, stop, period, delay, notice, stops,
state, created by and at, closed by and at). Selection with `from`/`to`: disruptions whose period
(`period_start`, `period_end`) overlaps the period, or whose `created_at` or `closed_at` falls in it (Lisbon days).

### TimetableVersionSummary and TimetableVersionDetail (`core`)

Summary: `timetableVersionId`, `lineId`, `directionId`, `serviceDayType`, `effectiveFrom`, `effectiveTo`,
`sourceDocumentName`, `sourceUrl`, `retrievedAt` (source fields may be empty, V9), `inEffect` (today in Lisbon is
within the range). Ordered by `effectiveFrom` descending.
Detail: the summary plus `trips[]` (`tripId`, `calls[]`: `stopId`, `stopName`, `time`, `dayOffset`), in the order of
the existing timetable answer of 003.

### ChangeRecord (`notification`, staff)

| Field | Source |
|---|---|
| `changeId`, `processedAt` | `processed_change` |
| `kind` | `SCHEDULE` if a `schedule_change` row exists, else `DISRUPTION` |
| `summary` | `content` of one `notification` of the change (H-07); empty when `notified` is 0 |
| `notified` | count of `notification` rows of the change |
| `read` | count of those with `read_at` set |

No account identifier is returned (C-02).

### SubscriptionCounts (`notification`, staff)

For one target (`kind`, `targetId`) and a period: `active` (now), `cancelled` (total), and `days[]` with `date`
(Lisbon), `created`, `cancelled`. No account identifier (C-02).

### NotificationRecord (`notification`, passenger)

The existing `Notification` of 009 plus `readAt` (additive). Reading the history does not set `read_at` (FR-012).

## Rules

- Every answer is computed when read; nothing is cached across requests.
- Passenger answers select by `account_id` = `sub` of the token, so other passengers' rows are never read (FR-014).
- Text fields are returned as stored; the web shows them as text.
