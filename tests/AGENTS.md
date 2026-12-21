# Tests AGENTS

This file scopes rules for `tests/` only. Root contract stays in `AGENTS.md`.

## Scope

- `tests/*.test.ts`: repo-level Node test runner cases.
- `tests/granite.ts`: shared granite test fixtures/helpers.
- `tests/e2e/*.spec.mjs`: browser end-to-end flows and regressions.
- `.work/e2e/`: e2e artifacts/output (do not check in generated artifacts unless explicitly required).

## Rules

- Prefer the narrowest test level that proves behavior.
- Keep e2e assertions user-observable and resilient to non-functional rendering variance.
- For behavior changes in features, update feature-local `FEATURE.md` and its `## Files`.
- Do not weaken, skip, or delete tests without an explicit reason in the change description.

## Commands

- `npm test [-- name]`: run unit/integration tests.
- `npm run test:baseline`: update/verify baseline counts; if locally raised, commit `tests/baseline.json`.
- `npm run test:coverage [-- name]`: run focused coverage checks.
- `npm run e2e`: run full browser flows.
