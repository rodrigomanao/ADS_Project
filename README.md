# MetroIsJustABus

Automated Software Engineering project for an urban bus network.

- [Initial requirements and open questions](Documentation/Structure.md)
- [Architecture diagram (v2, single shared database)](Documentation/Architecture-Diagram-v2.svg)
- [Feature specifications (Spec Kit artifacts)](.ai/sdd/specs/README.md)
- [Instructions for AI agents](AGENTS.md)
- [Using Spec Kit in this repository](Documentation/Como-usar-Spec-Kit.md)
- [CI pipeline and repository security (PL8)](Documentation/Pipeline.md)
- [Project prompt log](Documentation/Registo-de-Prompts.md)
- [Team plan: tasks, owners and timeline to the final delivery](Documentation/Team-Plan.md)

## Repository layout

The project follows the Spec-Driven Development structure of the PL5 exercise sheet: `AGENTS.md` at the
root, and an `.ai/` folder with project-wide steering files and one folder per feature.

![SDD directory structure from the PL5 exercise sheet](Documentation/sdd-directory-structure.png)

*Diagram from the course's PL5 exercise sheet (Tutorial 4, Spec-Driven Development).*

How our repository maps to the diagram:

| In the diagram | In this repository |
|---|---|
| `AGENTS.md` | [`AGENTS.md`](AGENTS.md) |
| `.ai/steering/` (`product.md`, `conventions.md`, `tech-stack.md`, `principles.md`) | [`.ai/steering/`](.ai/steering/), same four files |
| `.ai/sdd/specs/001-feature/` | [`.ai/sdd/specs/001-consulta-paragens-ordenadas/`](.ai/sdd/specs/001-consulta-paragens-ordenadas/) and [`002-ci-cd-pipeline/`](.ai/sdd/specs/002-ci-cd-pipeline/) |
| `requirements.md` | `spec.md` (GitHub Spec Kit name) |
| `design.md` | `plan.md` (GitHub Spec Kit name) |
| `tasks.md` | `tasks.md` |
| `.status` | Status column in [`.ai/sdd/specs/README.md`](.ai/sdd/specs/README.md) and the task checkboxes; there is no `.status` file |

```text
ADS_Project/
├── AGENTS.md              Entry point for AI coding agents: what to read, rules, commands
├── .ai/
│   ├── steering/          True for the whole project: product, principles, conventions, tech stack
│   └── sdd/specs/         True for one feature: spec, plan, tasks, review, validation
│       ├── 001-consulta-paragens-ordenadas/   RF-02, ordered stops of a line
│       └── 002-ci-cd-pipeline/                Milestone 2 pipeline
├── .github/
│   ├── workflows/ci.yml   CI pipeline (build, test, quality, images, publish)
│   ├── scripts/           Helper scripts used by the pipeline
│   ├── rulesets/          Branch protection for main, to import in GitHub
│   ├── CODEOWNERS         Who must review each path
│   └── dependabot.yml     Monthly update of the pinned GitHub Actions
├── Backend/services/
│   ├── core/              Spring Boot service (network, lines, stops, schedules); has code
│   ├── ticketing/         Tickets, validations, occupancy; README only
│   └── notification/      Subscriptions and notifications; README only
├── Frontend/apps/web/     Next.js web application; has code
├── Documentation/         Requirements, architecture diagrams, pipeline, prompt log, project statement
├── scripts/               Local helper scripts (verify-local.sh)
└── Makefile               Local commands (make verify, make up, ...)
```

Each component with code has its own README, Dockerfile and build files. `.specify/` (local GitHub Spec Kit
configuration) is not versioned: each team member keeps one adapted to the agent they use.

## Run locally

Requires Docker. From the repository root:

```bash
make            # list the commands
make verify     # test core (mvnw verify), then build and start the full stack and check /health
make up         # start PostgreSQL, core and web from your working tree (same stack as the VMs)
                # web on http://localhost:3000, core on http://localhost:8080/health
make staff      # local staff sign-in (created on the first run, in .local/)
make psql       # open the local database
make health     # check that both answer
make down       # stop them (make reset also deletes the local database)
```
