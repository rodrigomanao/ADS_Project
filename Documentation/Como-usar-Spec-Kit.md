# Using Spec Kit in This Project

This repository uses the GitHub Spec Kit 1.0.12 structure with Codex integration and PowerShell scripts, as in `MoreiraBranch`. Shared specifications live in [`.ai/sdd/specs/`](../.ai/sdd/specs/). The local Spec Kit configuration is in `.specify/`, and the Codex skills are in `.agents/skills/`; both directories are ignored by Git, because each team member keeps a configuration adapted to the agent they use.

**Location of the specifications (since 2026-11-10):** features live in `.ai/sdd/specs/`, following the directory structure of the PL5 exercise sheet, not in the Spec Kit default `specs/`. Spec Kit 1.0.12 looks for `specs/` at the repository root, so each member must point their local configuration to the new folder: in `.specify/scripts/bash/create-new-feature.sh` change `SPECS_DIR="$REPO_ROOT/specs"` to `SPECS_DIR="$REPO_ROOT/.ai/sdd/specs"` (or the equivalent line in the PowerShell script), and use `.ai/sdd/specs/<feature>` in `.specify/feature.json`.

In a checkout without this configuration, install `specify-cli` version 1.0.12 and initialize the project with Codex integration. From the repository root in PowerShell:

```powershell
uv tool install specify-cli==1.0.12
specify init --here --force --non-interactive --integration codex --script ps --ignore-agent-tools
Copy-Item Documentation/Constituicao.md .specify/memory/constitution.md
```

**Claude Code:** to use the commands as `/speckit-*` in Claude Code, add the integration once with `uvx --from git+https://github.com/github/spec-kit.git@v1.0.12 specify integration install claude --script ps` (creates `.claude/skills/`, not versioned). Also change the default `specs/` to `.ai/sdd/specs/` in `.claude/skills/speckit-specify/SKILL.md` and in `.specify/templates/plan-template.md` and `tasks-template.md`, so new features are created in the right folder; `specify integration upgrade` or `specify init --force` undo these edits.

**PowerShell execution policy:** Windows may refuse to run the `.ps1` scripts in `.specify/scripts/powershell/` from a normal terminal ("running scripts is disabled on this system"). Run them with `powershell -ExecutionPolicy Bypass -File <script> <arguments>` instead of changing the machine policy.

Before planning a feature, check that `.specify/memory/constitution.md` contains the same principles as [`Constituicao.md`](Constituicao.md) (version 1.0.0, ratified on 2026-11-24); copy the file again if it does not. For a new feature, begin with `$speckit-specify` and review the generated `spec.md`.

## RF-02 Feature

The four PL6 artifacts have preliminary versions: [`spec.md`](../.ai/sdd/specs/001-consulta-paragens-ordenadas/spec.md), [`plan.md`](../.ai/sdd/specs/001-consulta-paragens-ordenadas/plan.md), [`tasks.md`](../.ai/sdd/specs/001-consulta-paragens-ordenadas/tasks.md), and [`review.md`](../.ai/sdd/specs/001-consulta-paragens-ordenadas/review.md). The [project prompt log](Registo-de-Prompts.md) records the normalized PL6 prompts by date and effect. The [requirements checklist](../.ai/sdd/specs/001-consulta-paragens-ordenadas/checklists/requirements.md) only supports specification review; it is not an additional exercise deliverable.

1. The team reviews the four artifacts and confirms D-01 and A-01 or records necessary changes.
2. If questions arise that change feature behavior, use `$speckit-clarify` and update `spec.md`.
3. After changes, revisit `plan.md` and `tasks.md` with `$speckit-plan` and `$speckit-tasks` where applicable.
4. Use `$speckit-analyze` for another consistency check before PL7 implementation; incorporate only team-verified findings into `review.md`.

Names beginning with `$` invoke skills in the Codex chat; they are not PowerShell commands. Implementation belongs to PL7. PL6 ends with the specification, preliminary plan, tasks, and review.
