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

## Not run

- SC-001 route by route and SC-003 (`core` stopped) were not run as one check; T016 does them on the development deployment.
- The error page (`app/error.tsx`) was checked by its component test only; no page was made to fail on the stack.
- `npm run e2e` (the 003 journeys) was not run.
- The smoke test has not run on the development VM yet (T019).
