# AGENTS.md — instructions for AI coding agents

This file is the entry point for any AI agent (Codex, Copilot, Claude, others) working in this repository.
Read it first, then read the files it points to before changing anything.

## Read before you work

1. Project-wide context, in `.ai/steering/`: `product.md` (what we build), `principles.md`, `conventions.md`,
   `tech-stack.md` (technologies and architecture decisions, including the single shared PostgreSQL database).
2. The feature you are working on, in `.ai/sdd/specs/<number>-<name>/`: `spec.md` (requirements),
   `plan.md` (design), `tasks.md`, and `review.md` / `validation.md` when they exist.
3. Requirement identifiers (`RF-xx`, `RNF-xx`, `Q-xx`) in `Documentation/Structure.md`. The official project
   statement is `Documentation/Automated_Software_Development_Project_Complete.v1.0.pdf`.
4. Who owns what and the cross-feature decisions: `Documentation/Team-Plan.md` (section 6 lists assumptions other
   features must follow) and the team decisions in `Documentation/Structure.md` section 4.1. Before touching sign-in,
   protected endpoints or `core` migrations, also read
   `.ai/sdd/specs/005-accounts-and-access/contracts/access-token.md`.

## Rules

- Do not invent business rules, roles, infrastructure or decisions. If the specification does not say it,
  flag it as an open question and ask.
- Work from the feature's `tasks.md`; mark a task done only when its completion condition was actually checked.
- Never claim that a test, build or deployment passed unless you ran it. Say what was run and what was not.
- Do not change tests or acceptance criteria just to make code pass.
- Keep changes small and simple. Java code for `core` lives in package `metro.core`.
- Write code and documentation in English.
- Never commit secrets. Never push to `main`; work on a branch and open a pull request.
- Changes under `.github/` must keep the workflow security rules (`.github/scripts/check-workflows.sh`).

## Commands

- `make verify` — test `core`, then build and start the full local stack and check `/health` (needs Docker).
- `make up` / `make down` — start and stop PostgreSQL, `core` and `web` locally (built from the working tree; local key and passwords in `.local/`, git-ignored). `make reset` deletes the local database.
- `core`: `./mvnw verify` in `Backend/services/core`. `web`: `npm ci --ignore-scripts`, `npm run lint`,
  `npm test`, `npm run build` in `Frontend/apps/web`.

## Record your work

Add every prompt to `Documentation/Registo-de-Prompts.md` following the format at the end of that file:
date, verbatim or normalized text, tool/model, context, effect on artifacts, and the human review.
