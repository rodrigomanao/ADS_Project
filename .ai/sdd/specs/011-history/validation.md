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
