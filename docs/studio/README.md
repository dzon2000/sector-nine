# SEKTOR 9 — AI Game Development Studio

**Save-policy authority:** [ADR-0006](../decisions/0006-development-save-policy.md) removes legacy compatibility gates from v0.5 onward. Historical save fixtures/manual migrations are not required for these releases. Current-version restore, malformed-data rejection and explicit restart remain required.

**Scope:** project workflow and reusable OpenCode v2 and Codex agent configuration; no gameplay changes.
**Authority:** the human Product Owner approves gameplay/design/economy changes, work-package gates, acceptance and releases. Repository documents, not conversational memory, define approved implementation scope.

## Roles

| Participant | Responsibility | Writes source? | May approve release? |
| --- | --- | --- | --- |
| Product Owner (human) | Scope, design, balance, priorities, hands-on playtest, sign-off | May authorize changes | Yes, explicitly |
| `studio` (primary) | Coordinate handoffs, track gates, compile status | No | No |
| `architect` (subagent) | Inspect constraints, design technical solution, draft ADR/proposed AC map | No | No |
| `developer` (subagent) | Implement authorized work in TDD increments, maintain tests and evidence | Yes, after PO-approved scope | No |
| `qa` (subagent) | Independent code review, run checks, inspect acceptance/economy/migrations | No source edits | No |

Role permissions are guidance plus OpenCode tool restrictions, **not** a substitute for GitHub branch protection and human review. In particular, shell and external GitHub tools may need organization-level protection. Configure required CI/status checks and human approvals on `develop` in GitHub settings.

## Operational workflow

1. **Intake** — PO provides issue/version, objective, constraints, acceptance criteria and whether scope is approved. Studio inspects current branch, open PRs, frozen spec, ADRs, CI and pending gates.
2. **Design** — Architect loads `specification-audit` and (for engine changes) `deterministic-simulation`. Produces bounded work packages, AC-to-test mapping, risks, current-version persistence impact (migration only if explicitly scheduled) and proposed ADRs. Changes to economics or approved design stop for PO approval.
3. **Authorization** — PO explicitly approves the plan, frozen numbers and one work package/phase as required. An unapproved suggestion does not become an implementation task.
4. **Implement** — Developer loads `tdd-delivery` and relevant engine skill. Adds RED test before changing behavior, records failing assertion, implements GREEN, refactors, and reports commit/CI evidence. Work stays on feature branch; no implementation of later work packages by implication.
5. **Verify** — QA independently loads `game-qa`, checks change diff at a named commit, regression/acceptance matrix, and synthetic versus authentic current-version saves; logs blockers. Failure returns to Developer; a clean QA report proceeds to PO review.
6. **Human acceptance** — PO performs actual gameplay, UX, accessibility and current-version save/restore validation; QA can provide a reproducible checklist and analyze genuine exported recorder data using `human-playtest`. Never translate engine-only tests into player sign-off.
7. **Release gate** — QA uses `release-readiness` on exact proposed HEAD. Only the PO can separately authorize PR merge, tag and publishing. A WP approval is not release authorization.

For independent tasks, the studio can run read-only Architect and QA analysis in parallel. For implementation, preserve ordered **design → PO approval → Developer → QA → PO acceptance** handoffs. No agent may silently proceed through a missing gate.

## Handoff contract

Use [work-package template](work-package-template.md) in PR descriptions or validation reports. Every handoff should identify:
- source branch and **exact SHA**, spec/ADR revision and relevant GitHub issues;
- permitted scope and out-of-scope items;
- acceptance criterion IDs, tests and actual results (not just test intent);
- runtime and current-version save-schema effects, economics and determinism risks;
- CI URL attached to the **same SHA** (or clearly `NOT RUN`);
- human observations and missing data, explicitly marked;
- recommendation: **READY FOR PO / CHANGES REQUIRED / BLOCKED**.

QA must disagree with Developer if evidence is weak. `PASS` applies only to an executed check, `BLOCKED` to unsatisfied external/human gates, and `NOT RUN` to omitted verification. Archive any waiver explicitly.

## OpenCode usage

Run from the repository root with OpenCode v2. Project files auto-discover, and no model/provider is pinned: each subagent inherits the selected parent model unless local config overrides it. Use a stronger model for architecture/independent risk analysis and a cheaper appropriate model for bounded coding when desired.

- `/studio <goal or issue>` starts the coordinating `studio` primary agent.
- Alternatively select `studio` as the primary agent and ask it to delegate to `architect`, `developer`, and `qa`.
- Specialists are configured as subagents. Do not expect them to independently own a release.
- Skills load on demand by ID, e.g. `specification-audit`, `tdd-delivery`, `game-qa`.

OpenCode cannot enforce a **semantic** PO approval decision through Markdown alone. Preserve GitHub's required human review and protected release process.

## Codex usage

Codex discovers project-scoped custom subagents in `.codex/agents/*.toml`. This repository provides `architect`, `developer`, and `qa` profiles there. Start the primary Codex session as **Studio** using `AGENTS.md` and this playbook; Codex custom profiles are subagents, so there is no separate `studio` primary profile. Ask the primary session to use a named specialist when the task needs that role. Project skills are exposed to Codex through `.agents/skills/` links to the canonical `.opencode/skills/` files.

Codex custom agents inherit the parent session's tools and permissions. Their instructions preserve role boundaries as workflow guidance, but cannot reproduce OpenCode's per-agent tool allow/deny rules. Keep the primary session's normal approval and sandbox controls active, and maintain the human Product Owner gates described above. Codex supports subagent orchestration; use it for independent read-only Architect and QA analysis when appropriate, and keep implementation ordered after approval.

## Repository-specific release caution

The `v0.4` tag and `develop` were verified at `1056e793ae8e845bcbf14e090727d1c10552f6b9` on 2026-11-15. Older acceptance files contain pre-release status snapshots; these are not current v0.5 blockers or proof of unrecorded tests. Future releases still require exact-commit CI and separate human acceptance/release authorization.
