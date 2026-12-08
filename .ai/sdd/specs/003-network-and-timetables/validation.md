# Validation — Network and Timetables

**Status:** Partial (2026-12-03). Build, PostgreSQL, end-to-end and full-stack checks for US1–US3 and D-1 to D-5 ran and pass (see the last section). `ScheduleChanged` (T023) is done since 2026-12-04, see the last section. Still open: a by-hand staff check in the browser. The human comparison against the official documents (quickstart check 5, task T024) was dropped on 2026-12-08 by team decision and was never run.

## Completed checks

- `Backend/services/core`: `./mvnw -B -ntp -Dtest=OrderedStopsApiIntegrationTest,TimetableApiIntegrationTest test` — passed; 6 tests. Both integration suites applied Flyway V4 and exercised the APIs against H2.
- `Backend/services/core`: `./mvnw -B -ntp -Dtest=TimetableApiIntegrationTest,TimetableMigrationTest test` — passed; 5 tests, including the PostgreSQL V4/V5 legacy-seed reconciliation path.
- `Backend/services/core`: `./mvnw -B -ntp verify` — passed; 85 tests.
- `Frontend/apps/web`: `npm test` — passed; 47 tests across 10 files.
- `Frontend/apps/web`: `npm run lint` — passed.
- `Frontend/apps/web`: `npm run typecheck` — passed.
- `Frontend/apps/web`: `npm run build` — passed, including Next.js production compilation and TypeScript checks.
- Timetable tests use synthetic sample times and explicitly label their source as not official; no synthetic timetable is seeded into production migrations.

## Outstanding checks and evidence

- The existing local database had the old V3 checksum and original demo rows. Flyway repair was run against the local `core` schema, then `make up` applied V4/V5 without deleting the database volume. The local database now has the three Metro Mondego line designations and ordered stop counts 31/32/9; old demo stops are absent.
- `make health` passed: core `UP`, web and gateway HTTP 200, ticketing and notification `UP`.
- The user provided the official trip planner, travel/schedules pages, and both timetable PDF URLs. These identify source publications, but do not by themselves confirm the exact directional stop sequences, trip-to-line/direction mapping, or initial effective service date. PDF metadata dates are not treated as effective service dates. No official seed data has been added.
- Playwright is not configured in the web application, so the planned passenger end-to-end journey has not been run.
- Staff maintenance (T018–T022) was implemented on 2026-12-02; see below. `ScheduleChanged` publication (T023) still waits for U4's approved event contract.
- The full passenger/staff acceptance scenarios have not been run.

## Staff maintenance (US3, 2026-12-02)

Ran:
- `Backend/services/core`: `./mvnw -B -ntp verify` (Docker running): BUILD SUCCESS, 97 tests, 0 failures, Checkstyle clean. It includes `TimetableMaintenanceApiIntegrationTest`, 10 tests on H2 in PostgreSQL mode:
  - 401 without a token and 403 for a passenger;
  - a future version is saved, the previous one is kept, today's passenger read is unchanged, and the new version is selected from its effective date;
  - today or a past date gives `EFFECTIVE_DATE_NOT_FUTURE`;
  - a second version on the same date gives `TIMETABLE_VERSION_EXISTS`;
  - stops out of order, unknown stops and backwards times give `INVALID_TIMETABLE`; an after-midnight `dayOffset` is accepted;
  - a stop sequence can be extended; a change that moves stops used by published times gives `STOP_SEQUENCE_IN_USE`; unknown stops give `INVALID_STOP_SEQUENCE`.
- `Frontend/apps/web`: `npm test` (90 tests, including 13 in `staff-network-timetables.test.tsx`), `npm run lint`, `npm run typecheck`, `npm run build`: all pass.

Not run:
- the maintenance writes against PostgreSQL (only H2);
- the staff pages by hand in a browser against `make up` (T026);
- `ScheduleChanged` (T023, waits for U4).

### Follow-up of 2026-12-02 (feedback from @hramos08)

Feedback and changes:
- **Error page when saving.** Saving through the gateway (`localhost:8000`) showed "This page couldn't load". Cause: Nginx sent `Host`/`X-Forwarded-Host` without the port, so Next.js refused every Server Action, whose `Origin` was `localhost:8000`. `infra/dev/gateway/nginx.conf` now forwards `$http_host`. After the change, a Server Action request sent through the gateway with that origin passed the origin check.
- **Adding stops.** Staff can create stops and insert, move or remove stops. Published times move with their stops.
- **No source required.** A staff timetable version no longer needs a source (V8 makes the columns nullable).

Ran:
- `./mvnw verify`: 102 tests, BUILD SUCCESS. `CoreApplicationStartupTest` now expects migration 8.
- Web: 93 tests, lint, typecheck and build.
- `make up` applied V8 on the local PostgreSQL.
- Against that database through the API:
  - a new stop inserted at position 2 of `line-3`/`outbound` gave 200, and the 72 weekday trips kept their times;
  - a source-less Saturday version for tomorrow gave 201;
  - with that version present, restoring the original sequence was refused with 409 (the new stop was in use);
  - after the test version was deleted, the original sequence was restored and the test stop deleted.

Not run:
- the pages by hand in the browser.

### Second follow-up of 2026-12-02

Feedback:
- Changing or creating a stop was refused with "Published timetables use stops at positions this change would move or remove".
- Timetables should be easier to edit and have no official-document part.

Changes:
- **Stops can be changed freely.** Stops can be moved, removed, renamed and created. Times follow their stop; a removed stop's times are deleted, and trips left empty are deleted too. The `STOP_SEQUENCE_IN_USE` error no longer exists.
- **Timetable grid.** The page is a grid with one row per trip and a time input per stop. It opens with the timetable in effect for the chosen line, direction and day. "Add trip" copies the last trip N minutes later, and a trip can be removed. A step back of more than 12 hours is read as midnight; a smaller one is refused with the trip and stop named.
- **No source part.** The source fields were removed from the page.

Ran:
- `./mvnw verify`: 103 tests, BUILD SUCCESS. The maintenance class has 16 tests: move, remove, the empty trip deleted, rename, and new stops.
- Web: 94 tests, lint, typecheck and build.
- `make up`, then on the local PostgreSQL: in `line-3`/`return` I swapped stops 2 and 3, and all 616 weekday times stayed with their stops; restoring the order gave a timetable identical to the one before.

Not run:
- removing a stop on the real data, because it would delete official times (covered on H2);
- the pages by hand in the browser.

### Third follow-up of 2026-12-02 (map and new stops)

Feedback:
- A new stop did not appear on the map or in the staff area.
- After a stop was moved, the map showed it floating off the lines (screenshot: República moved on line 1).

Findings:
- In the local database `line-1`/`outbound` had República moved between Portagem and Parque. No new stop existed anywhere, including `network_stop`, which `core` fills as soon as it accepts a save with a new stop. So the new stop had never been saved: the gateway log has no failed save, and the page only adds a stop to the list until "Save stop sequence".
- The map merged the places that different lines give a shared stop into one average point. With República at different places on lines 1 and 3, that point fell between the lines.
- The same request sent to `core` did create a new stop. `/api/network` returned it, and the layout placed it on line 3.

Changes:
- `layoutNetwork` keeps one marker per place when lines put a stop more than 48 px apart, each with a unique `key`. The station card lists every line of the stop.
- The stop editor:
  - shows "You have changes that are not saved yet";
  - asks before the page is left with unsaved changes;
  - enables Save only with changes;
  - names the add button "Add to the list".

Ran:
- Web: 96 tests (2 new in `network-map.test.ts`), lint, typecheck and build.
- Layout probe on the live `/api/network` data: República now has two markers, at line 1's place and at line 3's place.
- `make up`.
- The test stop "Teste Nova" was removed from `line-3` and deleted. República on `line-1` stays where the student moved it.

Known limit: a new stop inserted between two stops that another line also serves is squeezed between them on the schematic drawing.

## Decisions D-1 to D-5 (2026-12-03)

Decisions of the feature owner, to be confirmed by the team (spec › Clarifications, open questions O-01 to O-03). Tasks T027–T037.

Ran (all on 2026-12-03, branch `feat/003-staff-maintenance`):
- `Backend/services/core`: `./mvnw -B -ntp verify` (Docker running): **BUILD SUCCESS, 475 tests, 0 failures**, Checkstyle clean. It includes:
  - `StopSequencePropagationTest`, 9 unit tests (forward and reverse stretches, removal, stop of one line only, new stop, repeated stop skipped);
  - the maintenance API tests twice, 25 on H2 (`TimetableMaintenanceApiIntegrationTest`) and the same 25 on PostgreSQL through Testcontainers (`TimetableMaintenancePostgresIntegrationTest`);
  - `CoreApplicationStartupTest` expecting migration 9.
- `Frontend/apps/web`: `npm test` (331 tests, 26 files), `npm run lint`, `npm run typecheck`, `npm run build`: all pass.
- `make up`, `make health`: core, web, gateway, ticketing and notification UP.
- `npm run e2e` (Playwright 1.65.2, installed Chrome, against `make up` through the gateway on `localhost:8000`): **3 passed**.
  - `e2e/timetable.spec.ts` (T016): the weekday timetable of República – Serpins in both directions matches `core` stop for stop and time for time; a selection without service says so.
  - `e2e/staff-maintenance.spec.ts` (T036), signed in with the local seeded staff account:
    - creates two stops on `line-3`/`outbound`, which the home map shows with their names (D-4);
    - adds them to `line-2`/`outbound`, after which the map has one marker listing both lines (D-4, shared stop);
    - edits a Sunday timetable in the grid (cell error, preview, save without a source; D-1, D-2);
    - swaps the two stops on `line-3`: the review lists `line-2` as also changing and one trip needing times; a time is typed and saved. `core`, the map and both line pages show the new order (D-3, D-5);
    - removes the test stops through the page and the API.
- Passenger pages by hand in the built-in browser: the home page with "Available lines" and the network map, the `line-2` return Saturday timetable with its official trips and source, and the `line-3` return stops in order.

Defect found and fixed:
- The stop-change preview returned 500 on PostgreSQL: the placeholder for a new stop (it contains a NUL character) reached SQL in `findStopNames`, and H2 had accepted it. The maintenance tests now also run on PostgreSQL. The new test went red, the code was fixed, and it is now green (commit `f112ba5`).

Local database notes (local only):
- This local database had applied the earlier `V8__optional_timetable_source` before `main` brought `V8__disruptions`. After the rename to V9, Flyway refused to start because of the V8 checksum. That one `flyway_schema_history` row was deleted by hand on the local database. `core` then applied V8 disruptions and V9. Any other local database that applied the old V8 needs the same step; no shared database had it.
- Left over from earlier failed e2e runs: 6 `network_stop` rows `stop-e2e-*` used by no direction, and version `staff-line-3-outbound-sunday_or_holiday-2029-05-26`, whose trips equal the version in effect. They do not affect the pages. The e2e tests now clean up before and after.

Not run:
- the staff pages by hand in the browser. Reading the local staff credentials was refused for the agent, so the staff journeys were run only by Playwright, as above;
- the comparison with the official PDFs (quickstart check 5); the seed provenance is recorded in T009/T017;
- `ScheduleChanged` (T023, waits for U4).

### Trial mode for stop changes (2026-12-03, @hramos08)

Request: "for now, when I change something in the lines, do not save it to the database; to experiment, just update the page."

Change:
- `/staff/network` runs in trial mode (`TRIAL_ONLY` in `app/staff/network/page.tsx`; set it to `false` to save again).
- "Review changes" still asks `core` for the read-only preview. "Apply on this page" replaces "Confirm and save" and applies the change, with the directions it propagates to, in the page's state only. New stops stay on the page and are sent as new in later reviews. "Discard trial changes" or a reload brings back the saved network.
- Passengers, the map and the line pages keep showing the saved network. Timetables are unchanged (still saved).

Ran: web lint, typecheck, `npm test` (333 tests, 2 new for trial mode) and `npm run build`: all pass.

Not run: the page by hand, and `npm run e2e`. While trial mode is on, `e2e/staff-maintenance.spec.ts` will fail, because it expects stop changes to be saved.

Known limit: the preview compares with the saved network, so after several trial changes on directions that share stops, the propagated order comes from the saved sequences, not from the earlier trial changes.

### Add and remove only (2026-12-03, @hramos08)

Request: "make it so stops cannot be changed, only added and removed."

Change: the stop editor at `/staff/network` no longer has the move (↑/↓) buttons or the name fields. A stop's name is plain text; staff add stops (existing or new, at a position) and remove them. Trial mode stays on. `core` is unchanged and still accepts reorders and renames through the API; only the page stopped offering them.

Ran: web lint, typecheck, `npm test` (333 tests) and `npm run build`: all pass. The tests that moved or renamed stops now check that the list offers neither, and the trial and preview tests use removals. `make up` rebuilt the stack; `make health` UP.

Not run: the page by hand.

### Staff e2e rewritten for trial mode and add-and-remove only (2026-12-03)

`e2e/staff-maintenance.spec.ts` now writes nothing:
- **Stops:**
  - the list has no move buttons or name fields;
  - a new stop is added and applied on the page;
  - removing Açude, on the stretch that lines 2 and 3 share, is reviewed with line 2 listed and applied on the page; line 2 shows it in the editor;
  - "Discard trial changes" brings the saved order back;
  - `core` and the line 2 page are unchanged.
- **Timetable:**
  - the date defaults to tomorrow;
  - a wrong cell is flagged and blocks the preview;
  - a removed trip opens the preview, then "Back to editing", with nothing saved.

Ran on 2026-12-03:
- The local stack had been stopped (no containers), so `make up` was run first; `make health` was UP.
- `npm run e2e`: **4 passed** (2 staff, 2 passenger).
- The local database counts before and after the run are the same: 36 stops, 142 direction stops, 18 versions, 16162 stop times.
- Web lint and typecheck pass.

### Trial changes kept in the browser and drawn on the map (2026-12-03, @hramos08)

Feedback: an added stop did not appear on the map, and it was gone when the student came back to the editor. Both came from trial mode, which kept the changes in the page's memory only. The student chose "Keep in the browser".

Change:
- `lib/trial-network.ts` keeps the trial changes in `localStorage`, by line and direction. Nothing goes to `core`.
- The stop editor reads and writes them, so they are still there when staff come back. "Discard trial changes" clears them.
- The home map (`NetworkMapSection`) draws the network with the trial changes on that browser only, with a note saying so. A trial-only stop's card says it is not saved and has no times, and asks `core` for none.
- Passengers, other browsers and the line pages keep the saved network.

Ran:
- Web: lint, typecheck, `npm test` (339 tests; new: `tests/trial-network.test.tsx` with 5 tests, and the editor test that changes survive a remount) and `npm run build`: all pass. The new tests were red first.
- `make up`, then `npm run e2e`: 4 passed. The staff journey now also checks that the trial stop is on the home map with the note, is still in the editor when it is opened again, and is gone from the map after discarding.
- Database counts before and after the e2e run are the same (36, 142, 18, 16162).
- Built-in browser: with a trial stop put in `localStorage`, the home map showed the note and the stop's card ("Trial stop: it is not saved and has no times yet"). The test entry was removed afterwards.

Not run: the staff editor by hand (only through Playwright).

### Times of a stop added in trial mode (2026-12-03, @hramos08)

Request: when a stop is added between two stops, ask how long it takes to reach it and how long from it to the next stop, and update every affected timetable. At the first position, only the minutes to the next stop; at the last, only the minutes from the stop before.

The student's answers:
- first position: the trips leave the new stop earlier, and their other times stay;
- the recalculated times stay in the browser as a trial.

Rules (`lib/trial-timetables.ts`):
- **Between two stops:** in every trip that runs from the stop before to the stop after, the new stop comes `toNew` minutes after the stop before. The stop after and every later stop move by `toNew + toNext` minus the minutes the trip took between the two.
- **First position:** trips that start at the old first stop leave the new stop `toNext` minutes earlier. A trip that would have to leave before the start of its service day refuses the change.
- **Last position:** trips that end at the old last stop reach the new stop `toNew` minutes later.
- **Other trips:** trips that do not run past the new stop are unchanged; no time is invented.
- **Removed stops:** they lose their times, also in the directions the removal propagates to.
- **Two new stops next to each other:** they are applied one at a time.

Where it shows, on that browser only:
- the stop editor ("Minutes from the stop before" and "Minutes to the stop after", only those that exist at the position; "The times of N trips were recalculated");
- `/staff/timetables`: the trial stops and times, with saving off and a note;
- the home map's next departures: `POST /api/departures` with the browser's trial timetables, used for that answer only.

Ran:
- Web: lint, typecheck, `npm test` (353 tests: new `tests/trial-timetables.test.ts` with 7 tests, plus editor, staff timetables, map and `POST /api/departures` tests) and `npm run build`: all pass. The new tests were red first.
- `make up`, then `npm run e2e`: **4 passed**. The staff journey adds a stop with 2 and 3 minutes, and `/staff/timetables` shows trip 1 with the new stop 2 minutes after Coimbra-B and Casa do Sal 5 minutes after it.
- Database counts are the same before and after (36, 142, 18, 16162).
- Through the gateway:
  - `POST /api/departures` with trial timetables of `line-3` outbound answered the next three departures of the trial stop;
  - an invalid body gave 400.

Not run: the staff pages by hand (only Playwright).

### Map with an added stop, and "Add trip" with times (2026-12-03, @hramos08)

Feedback, with a screenshot:
- With a stop "Helder" added before República on line 1, the map piled the names from Portagem to Norton de Matos on top of each other, and República had two markers.
- A new trip in the timetable grid should get times from the other trips.

**Map.**

Cause: `layoutNetwork` places first the line with the most stops and anchors the others on it. With the added stop, line 1 had as many stops as line 2 (32), so it became the first. Line 1's stop groups do not fit the drawing, so it was spread evenly, and line 2's shared stops followed those wrong places. This was reproduced on the live `/api/network` data before the fix.

Fix: among the lines with the most stops, the first placed is the first whose groups fit the drawing. If none fits, the longest is spread evenly, as before.

Tests in `network-map.test.ts`, red first: line 1 with one stop before República, one stop in the trunk, or two new stops. Each case keeps one marker for each shared stop, and no two names are closer than 12 px.

**Add trip.**

"Add empty trip" is now "Add trip" (`nextTrip` in `lib/staff-maintenance.ts`):
- it repeats the last trip, as far after it as the last two trips are apart at the first stop they both serve;
- with one trip, or no gap between the last two, it uses the "Minutes for copy and shift";
- with no trip, it is empty;
- past midnight, it is marked "next day".

Ran:
- Web: lint, typecheck, `npm test` (358 tests) and `npm run build`: all pass.
- `make up`, then `npm run e2e`: 4 passed. The database counts are the same (36, 142, 18, 16162).
- Built-in browser: with "Helder" before República as a trial in `localStorage`, the home map had 37 markers and no two names closer than 12 px. Portagem, Norton de Matos and República had one marker each. The test entry was removed afterwards.

Not run: "Add trip" by hand in the staff page (unit and component tests only).

### New trip could not be submitted; trip tools (2026-12-03, @hramos08)

Feedback (screenshot of "Minutes for copy and shift" next to "Add trip"):
- after adding a trip, the change could not be submitted;
- it was not clear what that field does;
- the option to put the trip where staff want was gone.

Findings, from a temporary Playwright probe in Chrome as staff (writing nothing):
- Without trial changes, "Add trip" and the preview worked. The new trip went to the end of 70+ columns, past midnight.
- With a trial stop added before the minutes were asked, as the student's browser had, `/staff/timetables` showed **0 trips** and "Preview changes" was off. That was the defect: a direction with trial stops but no trial times showed an empty grid.

Changes (`TimetableForm.tsx`, `tripAt` in `lib/staff-maintenance.ts`):
- **Trial stops without trial times:** the grid shows the trips in effect, each time under its stop, and empty cells under the trial stops.
- **Trial directions:** a timetable can be previewed and then "Apply on this page", which keeps it in the browser with the trial changes. It is never saved.
- **"New trip leaves at" + "Add trip":**
  - the field is filled with the suggestion (the gap between the last two trips), and staff can type any time;
  - the trip goes in its place by time, with the stops and running times of the trip that leaves just before it (or of the first trip);
  - a small hour after the evening's last trip is the next day.
- **"Add empty trip"** is back.
- **The minutes field** is now "Minutes for the copy (⧉) and shift (⇥) buttons", with a hint on ⧉, ⇥ and ✕.

Ran:
- Web: lint, typecheck, `npm test` (362 tests, the new ones red first) and `npm run build`: all pass.
- `make up`, then `npm run e2e`: 4 passed. The journeys now also check a trial timetable applied in the browser, and a trip added at a chosen time between trips 1 and 2.
- Database counts are the same before and after (36, 142, 18, 16162).
- Probe in Chrome as staff, with the student's case (trial stop "Helder", no trial times): 71 trips shown, Helder empty, a trip added and applied. The probe was deleted afterwards.

### Choosing where an added stop goes (2026-12-03, @hramos08)

Feedback: staff want to keep putting the new stop wherever they choose. Asked how; the student chose "choose the neighbour" over a position number.

Change (`StopSequenceForm.tsx`):
- The "Position (empty: at the end)" number is replaced by a list, "Where to add it":
  - "At the start, before [first stop]";
  - "After [stop]" for every stop of the list, the last one marked "(at the end)", which is the default.
- The list follows the stops on the page. After a stop is added, it goes back to the end.
- The minutes asked are unchanged: from the stop before, and to the stop after, only those that exist at the chosen place.

Ran:
- Web: lint, typecheck, `npm test` (363 tests; the updated and new ones red first) and `npm run build`: all pass.
- `make up`, then `npm run e2e`: 4 passed. The trial journey picks "After Coimbra-B" from the list.
- Database counts are the same before and after (36, 142, 18, 16162).

### Map with a stop of one line inside a shared stretch; timetables page with trial changes (2026-12-03, @hramos08)

Feedback (screenshot):
- line 2 got "Helder2" between Padrão and Meiral, which line 1 also runs, and line 1 got "Helder" before República;
- the map squeezed Helder2 against Meiral and drew Padrão, Meiral and República as interchanges;
- the timetables page did not show the new stops or what had changed.

Cause:
- A stop of one line inside a stretch it shares made that line's groups no longer match the drawing. Another line was placed first, and line 2's stops were spread around the new one.
- Interchanges counted a stop that one line alone serves as a place where the lines part ways.
- `/timetables` read only `core`; the trial changes are kept in the browser.

Changes:
- `network-geometry.ts`:
  - stops that one line alone serves, inside a stretch shared with the same lines on both sides (or at one of its ends), belong to that stretch;
  - interchanges pass over stops that one line alone serves.
- `/timetables` (`JourneyPlanner.tsx`, `page.tsx`):
  - in the browser that holds trial changes, the trial directions replace the saved ones;
  - trial stops show as "(trial stop)", in the lists and in the stops of a journey;
  - a note lists, per line, the stops added and removed, and says when the trips use trial times;
  - the page opens on a trial stop from the map;
  - trips are planned with the trial times through a new `POST /api/journeys`, which replaces `core`'s timetable of the same line, direction and day for that answer only.
  - The timetable check is shared with `POST /api/departures` (`isTrialTimetable` in `lib/trial-timetables.ts`).
- Not changed: the line pages (`/lines/{id}/stops`, `/lines/{id}/timetables`) still show the saved network only.

Ran:
- Web: lint, typecheck, `npm test` (369 tests; the new ones red first) and `npm run build`: all pass.
- `make up`, then `npm run e2e`: 4 passed. The trial journey now also checks that `/timetables` lists the trial stop, says what changed, and plans a direct 2-minute trip to it with the trial times.
- Database counts are the same before and after (36, 142, 18, 16162).
- In the browser pane, with the screenshot's case (Helder, Helder2):
  - `/timetables` listed both as trial stops, with the note "República – Serpins: added Helder." and "Coimbra-B – Serpins: added Helder2.";
  - the map labels did not overlap at Helder2, and the east arm kept the usual spacing between stops (29 units).
  - The pane was hidden, so its line-drawing animation did not run; the positions were read from the page and from `layoutNetwork`. The injected trial data was removed afterwards.
- Commits: at the student's request, the co-author line was removed from the 20 local commits of this branch (only the messages changed; the trees are the same), and commits are now made with the student as the only author.

### Trial mode removed: everything is saved in `core` (2026-12-03, @hramos08)

Request: remove the browser-only mode and save everything in the database, including what was built for trying it out.

Change:
- **Stop editor** (`/staff/network`): "Confirm and save" is back; "Apply on this page" and "Discard trial changes" are gone. A new stop asks for the minutes from the stop before and to the stop after, and offers the other lines that run straight between the same two stops (unticked). `core` computes the new stop's times and moves the later stops (contract: `minutesFromPrevious`, `minutesToNext`, `alsoIn`).
- **Timetable grid** (`/staff/timetables`): only "Confirm and save". Copy, shift with the trips they reach, departure order and moving the later stops of a trip when a time changes are kept; they now end in a saved version (from the date chosen, after today, Q-06).
- **Passenger pages**, the map, the departures and journey routes read `core` only again. The `metro.staff.trial*` keys left in a browser are ignored. Removed: `lib/trial-network.ts`, `lib/trial-timetables.ts` and their tests.

Ran:
- `core`: `./mvnw verify`, 483 tests (4 new for the minutes and `alsoIn`) and checkstyle, all pass;
- web: lint, typecheck, `npm test` (351 tests) and `npm run build`, all pass.

`e2e/staff-maintenance.spec.ts` rewritten: it reviews adding a stop (minutes, other lines offered unticked) and removing Açude (line 2 listed), goes back to editing each time and checks that `core` is unchanged. Not run, like the other e2e checks.

### `ScheduleChanged` and staff changes one at a time (T023, 2026-12-04)

Done by @Gmoreira346 (consumer, 009), who reports that @hramos08 and @MikeCelos agreed with `contracts/schedule-changed.md`.
Each version saved is written to the outbox of 004 in the same transaction. Both staff operations first lock the directions (commit `e746401`): a
timetable saved during a stop change lost its trips.

Ran, locally:
- `MaintenanceConcurrencyTest`, 36 tests on PostgreSQL: 35 failed before the lock; all pass.
- `ScheduleChangedPublicationTest`, 15 tests on PostgreSQL and RabbitMQ: all failed before the publication; all pass, unchanged.
- `core`: `./mvnw verify`, 534 tests and Checkstyle, all pass.

Not run: `make verify`, gateway, CI, and the consumer with the real event (009 T051).
