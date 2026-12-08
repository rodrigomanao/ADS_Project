# Validation: Web Foundation

**Date**: 2026-12-04 · **Branch**: `003-staff-ui` · **Who ran it**: @rodrigomanao with Claude Code

## Automated checks (2026-12-04)

In `Frontend/apps/web`:

- `npm run lint`: passes, no warnings.
- `npx tsc --noEmit`: passes.
- `npx vitest run`: 365 tests pass, including `tests/proxy.test.ts` (8 cases, SC-002), `tests/common-states.test.tsx` (3), `tests/signed-in.test.tsx` and the client tests.
- `npm run build`: passes.

## On the local stack (`make up`, web on port 3000)

- An unknown address (`/no-such-page`) answers HTTP 404 with the not-found page, at 1440 and 390 pixels wide (SC-004).
- The staff pages of 003 (`/staff/network`, `/staff/timetables`) with the guard, the header and the shared components: signed in as staff (local seed account), both widths.
- Disabled buttons show the not-allowed cursor (`/staff/network`, "Add to the list").

## Deployment smoke test (2026-12-04)

- `e2e/smoke.spec.ts` in `mcr.microsoft.com/playwright:v1.65.2-noble` against `make up` through the gateway (`http://host.docker.internal:8000`): 4 passed.
- With `ticketing` stopped: "the tickets page shows the tickets from ticketing" failed, the other 3 passed; `ticketing` started again afterwards.
- `bash .github/scripts/check-workflows.sh`: all 4 workflow files follow the security rules; `deploy.yml` parses as YAML.

## Server actions through the gateway (O-02, 2026-12-04)

- `/staff/timetables` signed in as staff, on `http://localhost:3000` and through the gateway `http://localhost:8000`: the server action that loads the timetable answered 200 on both, and the grid loaded on both.

## Smoke test on the development VM (T019, 2026-12-07)

- Deploy run [47818821353](https://github.com/rodrigomanao/ADS_Project/actions/runs/47818821353), after the merge of #106,
  commit `a5ef7cec23cfd6980ae5c2c01fe8ad69b716bc72`: every container healthy, then `e2e/smoke.spec.ts` against the VM
  through the gateway: **4 passed** (6.8 s); the commit got the status "Healthy and smoke-tested on the development VM;
  can be promoted". The two earlier deploys (runs 47475163656 and 47726686700) had no smoke step yet, so this is the
  first run (SC-005).
- From a laptop on the DEI VPN, `http://10.17.0.203`: `/gateway/health`, `/`, `/tickets`, `/timetables` answer 200;
  `/staff`, `/staff/history` and `/staff/validations` answer 307 to `/login` when not signed in.

## Not run

- SC-001 route by route and SC-003 (`core` stopped) were not run as one check; T016 does them on the development deployment.
- The error page (`app/error.tsx`) was checked by its component test only; no page was made to fail on the stack.
- `npm run e2e` (the 003 journeys) was not run.

## Development deployment, 2026-12-08 (about 02:00–02:20 Lisbon, by the agent)

Deploy run 47963683674 of `306c620` (`main`), `https://10.17.0.203` from the DEI VPN. Pages in Chrome (Claude in Chrome); the
student registered the two test passengers and signed in each account, the agent drove the pages. 8 December is a public
holiday: the Sunday-and-holiday timetable was offered. By decision of the student, no service was stopped on the shared VM,
so every "component down" scenario is still open. The five test disruptions had the notice "Teste de validação no dev
(2026-12-08). Pode ignorar.", ran 02:15–04:15 and were all closed by 02:16; a line-1 cancellation recorded at 00:14 by someone
else was left as it was.

- **SC-001: passed.** Every page renders inside the shared layout (header and footer): `/`, `/timetables`,
  `/lines/line-1/stops`, `/lines/line-1/timetables`, `/lines/line-2/timetables`, `/lines/line-3/stops`, `/tickets`, `/login`,
  `/register`; signed in, the `/account` pages (account, tickets, validate, history, notifications, subscriptions) and the
  staff pages (area, occupancy, history, disruptions); an unknown address → 404 page in the layout. Signed out, every
  `/account/*` and `/staff/*` page → `/login`; a passenger on a staff page → `/account`; staff land on `/staff`.
- `http://` → 301 to `https://`; `/gateway/health` `{"status":"UP"}`.
- **SC-003: not run**: stopping `core` on the shared VM was not wanted. T016 stays open for that part only.
