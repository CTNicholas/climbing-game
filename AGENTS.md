# AGENTS.md

Above the Merced is a Vite + TypeScript climbing game. Keep changes inside feature folders with explicit public surfaces and shared logic in `src/core`. A change is not done until `npm run check` is green, `npm run e2e` is green if any user flow changed, and every item in the completeness checklist is ticked.

Start with [FEATURE_MAP.md](FEATURE_MAP.md) to find ownership, then read the owning `FEATURE.md`.

## Layout

- `src/main.ts`: app entry only.
- `src/pitch/`: pitch and avatar composition only.
- `src/features/<name>/`: feature code, tests, and `FEATURE.md`.
- `src/core/{rig,math,texture}.ts`: shared rig, scalar math and texture decoding.
- `src/core/tests/`: core-focused tests.
- `tests/*.test.ts`: repo-level tests.
- `tests/granite.ts`: granite test helpers/fixtures.
- `tests/e2e/*.spec.mjs`: end-to-end user-flow tests.
- `tools/playtest.mjs`: scripted Chrome climbs on the Sunward Flake fixture. Check manual reset after an unprotected fall, recovery after a cam catch and two ascents with a final G to clip the piton. Use `wallURL` in `tools/views.mjs` for face-specific browser fixtures. Start direct drags at the projected fingertip or toe; grabbing elsewhere preserves the cursor offset.
- `tools/profile*.mjs`: Chrome timing and render comparisons for a separate diagnostic build only.
- Only `src/features/partners/` imports Liveblocks. Its server entry is never part of the browser bundle. `vite.config.ts` mounts `/api/partners` and, for local play only, the same-origin socket proxy.

## Dependency rules

- Features import other features only through explicit `index.ts` surfaces (no star exports).
- No feature-to-feature cycles; move shared code to `src/core` on second use.
- `src/main.ts` and `src/pitch/open.ts` compose behavior and do not own feature logic.

Use `npm run structure`, `npm run graph [-- name]`, and `npm run owner -- <path>` to verify boundaries and ownership.

## Feature anatomy

- Required shape: `src/features/<kebab-name>/index.ts` + implementation files + local tests + `FEATURE.md`.
- `FEATURE.md` describes observable behavior and includes `## Files` with repo-relative file paths and one-line purposes.
- Tests live next to feature logic when feature-local, otherwise in `tests/` by scope.

## Conventions

- No source comments except tool directives and justified suppressions. Put behavior explanations in tests or `FEATURE.md`.
- Keep suppressions single-line with an inline reason.
- Use generated commands rather than ad-hoc scripts for checks/fixes/scaffolding.
- Nested rules: `tests/AGENTS.md` covers test-only constraints.
- Commit and push each verified change to the current branch's upstream on `CTNicholas/climbing-game`. Include its tests and docs, leave unrelated edits out, and never force-push.

## Verification

| Command                                 | Proves                               | When                                     |
| --------------------------------------- | ------------------------------------ | ---------------------------------------- |
| `npm run typecheck`                     | types hold across the project        | after each edit series                   |
| `npm run lint`                          | lint rules pass                      | after each edit series                   |
| `npm run format:check`                  | formatting is correct                | before done                              |
| `npm test [-- name]`                    | targeted/default test pass           | while iterating                          |
| `npm run test:baseline`                 | baseline test set remains valid      | before done                              |
| `npm run check:feature -- <name\|path>` | scoped structural and quality checks | while iterating                          |
| `npm run check`                         | full project checks                  | before done                              |
| `npm run build`                         | production build succeeds            | before done                              |
| `npm run e2e`                           | user flows pass locally              | after user-flow changes                  |
| `npm run perf`                          | frame and scene budgets in Chrome    | before and after frame-path changes      |
| `npm run profile`                       | which stages or passes cost time     | when changing performance-sensitive code |
| `npm run check:all`                     | full check + e2e                     | multi-feature or release checks          |

While iterating, use `npm run check:feature -- <name|path>` and narrow test targets.
After an edit, Cursor and Claude format the changed file. Use `npm run fix [-- path]` to fix lint and formatting manually.
Fix the first failing gate, rerun that command, then run `npm run check`. The baseline grows locally; commit `tests/baseline.json` with new tests. Restore missing cases instead of lowering it.

## Frame performance

Treat load time, first input and frame pacing as part of gameplay. For renderer, animation, simulation, input, audio, multiplayer or asset changes:

1. Use `EVIDENCE=.work/before npm run perf` and a separate `EVIDENCE=.work/after` run on the same machine and browser. Run GPU work one job at a time. Compare follow, sustained drag, survey and eye views on every face at the same drawing buffer, including p95 frame time and frames over 25 ms. Record any resolution drop.
2. Use `npm run profile` to attribute costs before optimizing. Inspect first draw/uploads, first drag, slow frames and paired render timings. Check the new profile against the old one, then verify with the uninstrumented `perf` build. Keep probes out of normal play.
3. Keep deterministic resolution, draw and triangle limits in `tests/e2e/performance.spec.mjs`. On a known device use `PERF_MIN_FPS=50 npm run perf` to also require sustained speed and no auto-downscale. Investigate regressions; don't hide them by losing close-up detail, lowering quality or widening budgets.

## Completeness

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

## Running locally

- Runtime: Node 24+, `npm ci`.
- Local server path: Bun >= 1.3 for `npm run dev:local` (or `npm run preview:local` after build).
- Browser: Chrome installed or `CHROME_PATH` set.
- Isolation: each independent checkout uses its own build directory, free ports and ephemeral Liveblocks server. Set `PORT` for a stable address. Default to loopback; expose `PITCH_HOST` only by request.
- Launch: `/` starts on Copper Rift, lower right. Treat unspecified wall changes as Copper Rift only. Harder faces use `?wall=sundial`, `needle`, `switchback`, `glass`, `book` or `seam`. Keep the older Sunward Flake (`?wall=sunward`) and Split Pillar (`?wall=pillar&start=upper-left`) available. F2 lists six starts on each face, the character, local vegetation controls and a fatigue meter. Invite links name the face explicitly, including `?wall=rift`, and retain the start; the guest takes the opposite side.
- Split Pillar and Copper Rift ship with separate bakes. Run `blender --background --factory-startup --python-exit-code 1 --python tools/pillar.py` or `blender --background --factory-startup --python-exit-code 1 --python tools/rift.py` from the repo root in a separate process (Blender 5.3, two CC0 displacement scans cached in `.work/scans/`). Keep `rift.bin` and `rift-weather.webp` from the same bake; the deposit map depends on the exposed surfaces.
- Generate candidates offline with `blender --background --factory-startup --python-exit-code 1 --python tools/pitches.py -- 509 --edits tools/needle.json --proof`. Use `--self-test` after `--` to check the generator, including Copper compatibility. Keep proofs and manifests in `.work/pitches/`. See [pitch generation](README.md#generating-pitches) for formations, recipes and installing a matched pair with `--install SEED --face NAME`. Verify both ascents and cam access before shipping.
- Browser checks run against the production bundle. Set `EVIDENCE` for a separate output directory. `npm run test:coverage -- <feature>` reports unexercised lines without a global percentage gate.
- Test data is local and keyless. For a hosted-service smoke test, supply `LIVEBLOCKS_SECRET_KEY` in the server environment or gitignored `.env.local`, restart `npm run dev`, and invite a second browser. Never put this key in a `VITE_` variable. Local Liveblocks runs use their own temporary credentials. Hosted access and public deployment are not verified by local checks.

## Adding or changing a feature

1. Find ownership in `FEATURE_MAP.md` and read the current `FEATURE.md`.
2. For new work, scaffold with `npm run new:feature -- <kebab-name> '<Summary.>'`.
3. Update behavior docs in the feature `FEATURE.md` and maintain its `## Files`.
4. Implement inside the feature and export only public API from `index.ts`.
5. Iterate with `npm run check:feature -- <name|path>`.
6. Run `npm run check`; run `npm run e2e` when user flows changed.
7. Run `npm run check:all` before handoff when change spans multiple flows.
8. See [a worked change](docs/EXAMPLE_CHANGE.md) for an example.
