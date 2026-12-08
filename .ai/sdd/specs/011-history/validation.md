# Validation — History (011)

Only what was run is recorded here. Machine: macOS 27.0.1, Docker 29.8.0, Node v26.10.0; Testcontainers run with
`TESTCONTAINERS_RYUK_DISABLED=true` (Ryuk could not connect on this machine). Not CI. Base commit `8a31359`, changes
in the working tree of branch `011-history`.

## Automated checks (T028, 2026-12-05)

| Command | Result |
|---|---|
| `./mvnw -o verify` in ticketing | BUILD SUCCESS, 209 tests, 0 Checkstyle violations |
| `./mvnw -o verify` in core | BUILD SUCCESS, 541 tests, 0 Checkstyle violations. First run failed with "too many clients already": the two new `@SpringBootTest` classes each started a context; merged into `HistoryApiTest` |
| `./mvnw -o verify` in notification | BUILD SUCCESS, 730 tests, 0 Checkstyle violations. Earlier runs had 21 errors in `ScheduleConsumerTest` ("too many clients already"), also when run alone: the new `StaffHistoryTest` adds a Spring context; its connection pool was set to 2 |
| web `npm run lint`, `npx tsc --noEmit`, `npm test`, `npm run build` | passed; 628 tests in 36 files; build lists `/account/history` and `/staff/history` |

`NoDeletionTest` passes in the three services. In core it lists two known deletions of 003
(`JdbcTimetableMaintenanceRepository.replaceStopSequence` deletes `scheduled_stop_time` and `scheduled_trip` rows):
R-02, for the owner of 003.

## Quickstart scenarios on `make up` (T029, 2026-12-05, Saturday about 01:20 Lisbon)

Run through the API (curl through the gateway on :8000 and core on :8080) with the local staff account and a test
passenger created for this run (credentials in `.local/`, git-ignored). The web pages were **not** checked signed in
in the browser: the browser only confirmed that `/account/history` sends a visitor to sign in.

| # | Result |
|---|---|
| 1 | Partly. One single ticket bought, validated on a Saturday trip of line 1 (accepted), then again (refused, `TICKET_USED`: a single ticket is used after one validation, so the quickstart's `ALREADY_VALIDATED_ON_TRIP` applies to a pass). `GET /history/tickets` shows `ACTIVE`, `USED`; `GET /history/validations` shows both attempts. No 24-hour pass bought. |
| 2 | Not run (no second passenger); covered by `OwnHistoryTest`. |
| 3 | Pass (API): period = today, filtered by the ticket: 1 accepted, 1 refused, 2 records. |
| 4 | Pass (API): staff ticket answer has `pricePaidCents` 150, state changes `ACTIVE`, `USED`, 2 attempts. |
| 5 | Pass: 2026-10-01 to 2026-11-10 refused with `INVALID_PARAMETER`. |
| 6 | Partly. A line-1 delay of 7 min was created and closed; the disruptions list for today shows it `CLOSED` with creator and closer. The processed change shows kind `DISRUPTION`, notified 1, read 0, no `because`; the passenger's notification has no `readAt`. Reading it and seeing read = 1 was not run. |
| 7 | Partly. Line 1 outbound Saturday lists one version (from 2026-11-28, in effect, with its source). No timetable change was made, so the previous-version case was not run here; covered by `HistoryApiTest`. |
| 8 | Pass: line 1 has active 1, cancelled 0, today created 1; no account id in the answer. |
| 9 | Not run. Unavailability of a part is covered by the web tests only. |
| 10 | Partly: a passenger asking for staff validation history gets 403. The visitor case (401) was not run on the stack; covered by the service tests. |

**Not run**: the signed-in pages in the browser, scenario 9 on the stack, the SC-003 load check (needs 012), CI.

## Development deployment, 2026-12-08 (about 02:00–02:20 Lisbon, by the agent)

Deploy run 47963683674 of `306c620` (`main`), `https://10.17.0.203` from the DEI VPN. Pages in Chrome (Claude in Chrome); the
student registered the two test passengers and signed in each account, the agent drove the pages. 8 December is a public
holiday: the Sunday-and-holiday timetable was offered. By decision of the student, no service was stopped on the shared VM,
so every "component down" scenario is still open. The five test disruptions had the notice "Teste de validação no dev
(2026-12-08). Pode ignorar.", ran 02:15–04:15 and were all closed by 02:16; a line-1 cancellation recorded at 00:14 by someone
else was left as it was.

- **Scenario 1: passed.** A's `/account/history`: the pass "Active" and the single "Active" then "Used" with times and prices;
  the validations tab lists five attempts (three accepted, two refused with "Not a use of the ticket").
- **Scenario 2: passed.** B's history: "You have no tickets yet.", "You have not validated a ticket yet."; A's pass in B's
  validate form → "not found".
- **Scenario 3: passed.** Staff Validations with A's single ticket: 1 accepted / 1 refused; filter "Refused" → the one refusal.
- **Scenario 4: passed.** Tickets tab with A's single: Single ticket, 1.50 €, Used, bought 02:00, Active 02:00 → Used 02:01,
  both attempts.
- **Scenario 5: passed.** 30 Oct to 8 Dec → "Choose a period of at most 31 days whose end is not before its start."
- **Scenario 6, adapted: passed.** A had Delays off, so a cancellation on line 1 was used instead of a delay. Disruptions tab:
  all five with recorder, the closed one with "closed by Operations Staff, 02:12". Notifications tab: cancellation notified 1,
  read 0. A read it in the inbox; A's history Notifications tab: "Received 02:10 · read 02:17". The staff "read" count after
  that was not looked at again.
- **Scenario 8: passed.** Line 1: "1 following line-1 now · 0 cancelled · 1 new in the period"; "Counts only: no passenger is
  identified here."
- **Scenario 10: partly.** Visitor: the staff history API → 401, page → `/login`; passenger: page → `/account`.
- Not run: 7 (would change a real timetable on the shared VM; the Timetables tab lists the version in effect from 28 Nov 2026),
  9 (`notification` stopped).
- Found: the history tables show identifiers (`line-1`, `mm-2026-11-28-u2-Dom-0-65`, `stop-portagem`, `line-3`) where the other
  pages show names.
