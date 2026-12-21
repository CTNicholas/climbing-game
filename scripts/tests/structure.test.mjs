import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { main } from '../structure.mjs'

const COMPLETENESS_BLOCK = `<!-- sync:completeness:start -->
- [ ] Keep this synced.
<!-- sync:completeness:end -->`

async function writeFile(rootDir, relPath, content) {
  const absPath = path.join(rootDir, relPath)
  await fs.mkdir(path.dirname(absPath), { recursive: true })
  await fs.writeFile(absPath, content, 'utf8')
}

async function createValidFixture(rootDir) {
  const files = {
    'AGENTS.md': `# AGENTS.md

Start with [FEATURE_MAP.md](FEATURE_MAP.md).

${COMPLETENESS_BLOCK}
`,
    'FEATURE_MAP.md': `# Feature map

Find ownership in [AGENTS.md](AGENTS.md).

## Features

| Feature | What a user can do | Also called |
| --- | --- | --- |
| [alpha](src/features/alpha/FEATURE.md) | Browse alpha trails. | |
| [partners](src/features/partners/FEATURE.md) | Connect partner services. | |

## Composition

| Composition | Purpose |
| --- | --- |
| [pitch](src/pitch/FEATURE.md) | Describe the pitch composition. |

## Shared code

| Shared | Purpose |
| --- | --- |
| [math](src/core/math.ts) | Math helpers for motion. |
| [rig](src/core/rig.ts) | Rig helpers for joints. |
`,
    'src/main.ts': `export const boot = 'main'\n`,
    'src/pitch/scene.ts': `export const scene = 'pitch'\n`,
    'src/pitch/FEATURE.md': `# Pitch

Describe the composition purpose.

## Files

- \`src/pitch/scene.ts\`: Composition scene file.
`,
    'src/features/alpha/index.ts': `export { alphaName } from './internal.ts'\n`,
    'src/features/alpha/internal.ts': `export const alphaName = 'alpha'\n`,
    'src/features/alpha/tests/alpha.test.ts': `import { alphaName } from '../index.ts'
import assert from 'node:assert/strict'

assert.equal(alphaName, 'alpha')
`,
    'src/features/alpha/FEATURE.md': `# Alpha

Browse alpha trails.

## Files

- \`src/features/alpha/index.ts\`: Public surface.
- \`src/features/alpha/internal.ts\`: Internal feature logic.
- \`src/features/alpha/tests/alpha.test.ts\`: Feature tests.
`,
    'src/features/partners/index.ts': `export const partners = 'partners'\n`,
    'src/features/partners/tests/partners.test.ts': `import assert from 'node:assert/strict'
import { partners } from '../index.ts'

assert.equal(partners, 'partners')
`,
    'src/features/partners/FEATURE.md': `# Partners

Connect partner services.

## Files

- \`src/features/partners/index.ts\`: Public surface.
- \`src/features/partners/tests/partners.test.ts\`: Feature tests.
`,
    'src/core/math.ts': `export const add = (a, b) => a + b\n`,
    'src/core/rig.ts': `export const rig = () => 'rig'\n`,
    'src/core/tests/math.test.ts': `import assert from 'node:assert/strict'
import { add } from '../math.ts'

assert.equal(add(1, 2), 3)
`,
    'src/core/tests/rig.test.ts': `import assert from 'node:assert/strict'
import { rig } from '../rig.ts'

assert.equal(rig(), 'rig')
`,
    'tests/granite.ts': `export const granite = true\n`,
    'tests/e2e/smoke.spec.mjs': `export default {}\n`,
    'tools/helpers.mjs': `export const helper = true\n`,
  }

  for (const [relPath, content] of Object.entries(files)) {
    await writeFile(rootDir, relPath, content)
  }
}

function createCapture() {
  return {
    buffer: '',
    write(chunk) {
      this.buffer += String(chunk)
    },
    toString() {
      return this.buffer
    },
  }
}

async function runCheck(rootDir, args = []) {
  const stdout = createCapture()
  const stderr = createCapture()
  const code = await main(args, { rootDir, stdout, stderr })
  return { code, stdout: stdout.toString(), stderr: stderr.toString() }
}

async function withFixture(run) {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'structure-check-'))
  try {
    await createValidFixture(tempRoot)
    return await run(tempRoot)
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true })
  }
}

test('base fixture passes structure check', async () =>
  withFixture(async (rootDir) => {
    const result = await runCheck(rootDir)
    assert.equal(result.code, 0)
    assert.match(result.stdout, /Structure check passed/)
  }))

test('reports no-claude-md when CLAUDE.md exists', async () =>
  withFixture(async (rootDir) => {
    await writeFile(rootDir, 'CLAUDE.md', '# Legacy\n')
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /no-claude-md —/)
  }))

test('reports anatomy when feature index.ts is missing', async () =>
  withFixture(async (rootDir) => {
    await fs.rm(path.join(rootDir, 'src/features/alpha/index.ts'))
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /anatomy — Feature is missing index\.ts/)
  }))

test('reports feature-files for unlisted feature file', async () =>
  withFixture(async (rootDir) => {
    await writeFile(rootDir, 'src/features/alpha/new-file.ts', `export const x = 1\n`)
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /feature-files — .*not listed under ## Files/)
  }))

test('reports conventions for non-partners liveblocks import', async () =>
  withFixture(async (rootDir) => {
    await writeFile(
      rootDir,
      'src/features/alpha/internal.ts',
      `import { createClient } from '@liveblocks/client'
export const alphaName = createClient ? 'alpha' : 'alpha'
`,
    )
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /conventions — Only src\/features\/partners\/ may import @liveblocks/)
  }))

test('reports public-surface for cross-feature internal import', async () =>
  withFixture(async (rootDir) => {
    await writeFile(
      rootDir,
      'src/features/alpha/internal.ts',
      `import { partners } from '../partners/tests/partners.test.ts'
export const alphaName = partners
`,
    )
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /public-surface —/)
  }))

test('reports cycle for production feature cycle', async () =>
  withFixture(async (rootDir) => {
    await writeFile(
      rootDir,
      'src/features/alpha/internal.ts',
      `import { partners } from '../partners/index.ts'
export const alphaName = partners
`,
    )
    await writeFile(
      rootDir,
      'src/features/partners/index.ts',
      `import { alphaName } from '../alpha/index.ts'
export const partners = alphaName
`,
    )
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /cycle — Feature cycle detected/)
  }))

test('reports test-infra when production imports tests helper', async () =>
  withFixture(async (rootDir) => {
    await writeFile(
      rootDir,
      'src/features/alpha/internal.ts',
      `import { granite } from '../../../tests/granite.ts'
export const alphaName = granite ? 'alpha' : 'alpha'
`,
    )
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /test-infra — Production code may not import shared test infrastructure/)
  }))

test('reports test-placement when core test is missing', async () =>
  withFixture(async (rootDir) => {
    await fs.rm(path.join(rootDir, 'src/core/tests/math.test.ts'))
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /test-placement — Core module is missing its matching test file/)
  }))

test('reports feature-map for mismatched feature summary', async () =>
  withFixture(async (rootDir) => {
    await writeFile(
      rootDir,
      'FEATURE_MAP.md',
      `# Feature map

Find ownership in [AGENTS.md](AGENTS.md).

## Features

| Feature | What a user can do | Also called |
| --- | --- | --- |
| [alpha](src/features/alpha/FEATURE.md) | Wrong sentence. | |
| [partners](src/features/partners/FEATURE.md) | Connect partner services. | |

## Composition

| Composition | Purpose |
| --- | --- |
| [pitch](src/pitch/FEATURE.md) | Describe the pitch composition. |

## Shared code

| Shared | Purpose |
| --- | --- |
| [math](src/core/math.ts) | Math helpers for motion. |
| [rig](src/core/rig.ts) | Rig helpers for joints. |
`,
    )
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /feature-map — Summary for alpha differs/)
  }))

test('reports legacy when legacy.json and table differ', async () =>
  withFixture(async (rootDir) => {
    await writeFile(rootDir, 'scripts/legacy.json', `{"src/old.ts":"src/features/alpha"}`)
    await writeFile(
      rootDir,
      'FEATURE_MAP.md',
      `# Feature map

Find ownership in [AGENTS.md](AGENTS.md).

## Features

| Feature | What a user can do | Also called |
| --- | --- | --- |
| [alpha](src/features/alpha/FEATURE.md) | Browse alpha trails. | |
| [partners](src/features/partners/FEATURE.md) | Connect partner services. | |

## Composition

| Composition | Purpose |
| --- | --- |
| [pitch](src/pitch/FEATURE.md) | Describe the pitch composition. |

## Shared code

| Shared | Purpose |
| --- | --- |
| [math](src/core/math.ts) | Math helpers for motion. |
| [rig](src/core/rig.ts) | Rig helpers for joints. |

## Not yet migrated

| Legacy path | Moving to |
| --- | --- |
| \`src/another.ts\` | \`src/features/alpha\` |
`,
    )
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /legacy — legacy\.json entries must match FEATURE_MAP\.md/)
  }))

test('reports sync when review skill completeness block differs', async () =>
  withFixture(async (rootDir) => {
    await writeFile(
      rootDir,
      '.claude/skills/above-the-merced-review/SKILL.md',
      `# Review skill

<!-- sync:completeness:start -->
- [ ] Different checklist line.
<!-- sync:completeness:end -->
`,
    )
    const result = await runCheck(rootDir)
    assert.equal(result.code, 1)
    assert.match(result.stderr, /sync — Completeness checklist differs/)
  }))

test('size warning does not fail check', async () =>
  withFixture(async (rootDir) => {
    const lines = Array.from({ length: 320 }, (_, i) => `export const n${i} = ${i}`).join('\n')
    await writeFile(rootDir, 'src/features/alpha/huge.ts', `${lines}\n`)
    await writeFile(
      rootDir,
      'src/features/alpha/FEATURE.md',
      `# Alpha

Browse alpha trails.

## Files

- \`src/features/alpha/huge.ts\`: Large source file.
- \`src/features/alpha/index.ts\`: Public surface.
- \`src/features/alpha/internal.ts\`: Internal feature logic.
- \`src/features/alpha/tests/alpha.test.ts\`: Feature tests.
`,
    )
    const result = await runCheck(rootDir)
    assert.equal(result.code, 0)
    assert.match(result.stdout, /size \(warn\)/)
  }))

test('graph and owner modes work with fixture', async () =>
  withFixture(async (rootDir) => {
    await writeFile(
      rootDir,
      'src/features/alpha/internal.ts',
      `import { partners } from '../partners/index.ts'
export const alphaName = partners
`,
    )
    let result = await runCheck(rootDir, ['--graph', 'alpha'])
    assert.equal(result.code, 0)
    assert.match(result.stdout, /alpha -> partners/)

    result = await runCheck(rootDir, ['--owner', 'src/features/alpha/internal.ts', 'src/main.ts'])
    assert.equal(result.code, 0)
    assert.match(result.stdout, /feature:alpha/)
    assert.match(result.stdout, /entry/)
  }))

for (const [file, source, message] of [
  ['src/core/rig.ts', `import '../features/alpha'`, /layer —/],
  ['src/old.ts', `export const old=0`, /layer —/],
  ['src/main.ts', `import './core/math'`, /layer —/],
  ['src/features/alpha/index.ts', `export * from './internal'`, /public-surface —/],
  ['src/features/alpha/internal.ts', `import '../partners/server'`, /server —/],
  ['src/features/partners/index.ts', `import '@liveblocks/node'`, /server —/],
  ['src/features/alpha/internal.ts', `// @ts-ignore\nconst n = 42`, /comments —/],
  ['src/features/alpha/internal.ts', `/* outdated */`, /comments —/],
  ['src/features/alpha/foo.test.ts', `export const test = true`, /test-placement —/],
  ['src/main.ts', `x()\n`.repeat(14), /entry —/],
  ['src/features/alpha/FEATURE.md', '## Files\n- `gone.ts`: Old entry.', /Remove duplicate or stale/],
  ['FEATURE_MAP.md', '## Features\n\nMissing', /feature-map —/],
]) {
  test(`rejects ${message} in ${file} (${source.slice(0, 12).trim()})`, () =>
    withFixture(async (rootDir) => {
      await writeFile(rootDir, file, source)
      const result = await runCheck(rootDir)
      assert.equal(result.code, 1)
      assert.match(result.stderr, message)
    }))
}
