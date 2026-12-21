---
name: 'above-the-merced-review'
description: >-
  Review a local diff or branch against AGENTS.md and FEATURE docs for this
  repository. Confirm checks are green and report only issues checks cannot
  catch: behavior bugs, missing tests/docs, architecture shortcuts, and gate drift.
---

# Reviewing changes in Above the Merced

Your job is to find what `npm run check` cannot: wrong behavior, missing tests/docs, and boundary shortcuts.

## 1. Get the change

- Working tree: `git diff HEAD` and `git status --porcelain`.
- Branch: `git diff <base>...HEAD` and `git log --oneline <base>..HEAD`.
- Map touched files with `npm run owner -- <path>`.

## 2. Gate on the checks

- Run `npm run check`.
- If user flows changed, run `npm run e2e` (or `npm run check:all`).
- If checks are red, report first failing command/errors under "Checks", then stop unless early feedback was requested.

## 3. Load the contract

- Read `AGENTS.md`.
- Read `FEATURE_MAP.md`.
- Read each touched feature's `FEATURE.md`.
- Read nested `tests/AGENTS.md` for test-path rules.
- Reference `docs/EXAMPLE_CHANGE.md` when present.

## 4. Review

Focus on correctness and user-observable behavior first.

<!-- sync:review-hazards:start -->

### Hazards specific to this repo

- Rope/load transfer must stay stable; stale/disconnected partner state must not yank players.
- Climbing controls/camera behavior in solo mode must remain unchanged unless explicitly intended.
- Protection flow (`G`, `T`, `B`) must reject invalid states cleanly and preserve rack accounting.
- Granite rendering/path projection agreement must remain consistent for collision and visuals.
- Partner networking must stay isolated to `partners/` and server-only `partners/server.ts`.

### Architecture and contract

- Keep `src/main.ts` thin and `src/pitch/open.ts` as composition only.
- No feature cycles; share second-use logic via `src/core/{rig,math,texture}.ts`.
- Features export public API through explicit `index.ts` (no star exports).
- Feature `FEATURE.md` updates describe behavior and keep `## Files` accurate.
- Gate changes (check scripts, CI, lint/format/type settings, test baselines, AGENTS/review docs) require explicit justification.

<!-- sync:review-hazards:end -->

### Completeness

<!-- sync:completeness:start -->

- [ ] New behaviour has a test at the right level (unit, component or browser), written before the code,
      and the test would fail if the behaviour broke. A new branch with no
      test isn't complete.
- [ ] The owning FEATURE.md describes the new or changed behaviour. If the
      feature's scope changed, its first line (and so its FEATURE_MAP.md row)
      still says what a user can do, and any new name users call it is in
      "Also called".
- [ ] New public pieces are exported from the public surface; internals are not.
- [ ] If a route, script or rule changed, AGENTS.md says so.
- [ ] Frame-path changes have a before/after comparison and a profile, with any regression explained.
- [ ] No test was deleted, skipped or weakened without a reason in the PR.
- [ ] Every new suppression's reason holds up.

<!-- sync:completeness:end -->

## 5. Report

Use this shape:

```text
Verdict: approve | request changes | discuss
Checks: <what ran, result>   Read: <docs read>

Blocking
1. path:line — issue, concrete failure, fix. (confirmed|suspected)

Should fix
1. ...

Contract drift
- ...

Not verified
- ...
```

If no issues: `Verdict: approve` with checks/docs read listed.
