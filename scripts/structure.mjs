import { existsSync, globSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import ts from 'typescript'

const feature = (path) => path.match(/^src\/features\/([^/]+)\//)?.[1]
const owner = (path) => {
  if (feature(path)) return `feature:${feature(path)}`
  if (path === 'src/main.ts') return 'entry'
  if (path.startsWith('src/')) return path.split('/')[1]
  return path.split('/')[0]
}
const isTest = (path) => /(^|\/)tests\/|\.test\.|\.spec\./.test(path)
const docBlock = (text) =>
  text.match(/<!-- sync:completeness:start -->[\s\S]*?<!-- sync:completeness:end -->/)?.[0]
const rows = (text, heading) =>
  (text.split('## ' + heading + '\n')[1] ?? '')
    .split('\n## ')[0]
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim().replaceAll('`', '')),
    )

export function main(
  argv = process.argv.slice(2),
  { rootDir = process.cwd(), stdout = process.stdout, stderr = process.stderr } = {},
) {
  const [mode, ...args] = argv
  const exists = (file) => existsSync(join(rootDir, file))
  const read = (file) => (exists(file) ? readFileSync(join(rootDir, file), 'utf8') : '')
  const glob = (pattern) =>
    globSync(pattern, { cwd: rootDir })
      .filter((file) => statSync(join(rootDir, file)).isFile())
      .sort()
  const features = globSync('src/features/*', { cwd: rootDir })
    .map((path) => path.split('/')[2])
    .sort()
  const graph = new Map(features.map((name) => [name, new Set()]))
  let problems = 0
  function fail(path, rule, message) {
    stderr.write(`${path}: ${rule} — ${message}\n`)
    problems++
  }
  const usage = () => {
    stderr.write('Usage: node scripts/structure.mjs [--graph [feature] | --owner path ...]\n')
    return 2
  }
  if (mode === '--owner') {
    if (!args.length) return usage()
    for (const arg of args) {
      const file = relative(rootDir, resolve(rootDir, arg))
      if (!file || file.startsWith('..') || !exists(file)) return usage()
      const path = statSync(join(rootDir, file)).isDirectory() ? file + '/' : file
      const doc = feature(path)
        ? `src/features/${feature(path)}/FEATURE.md`
        : owner(path) === 'pitch'
          ? 'src/pitch/FEATURE.md'
          : 'AGENTS.md'
      stdout.write(`${file}: ${owner(path)} → ${doc}\n`)
    }
    return 0
  }
  if (mode && (mode !== '--graph' || args.length > 1 || (args[0] && !graph.has(args[0])))) return usage()

  const map = read('FEATURE_MAP.md')
  const legacy = JSON.parse(read('scripts/legacy.json') || '{}')
  const old = Object.fromEntries(rows(map, 'Not yet migrated'))
  if (JSON.stringify(old) !== JSON.stringify(legacy))
    fail(
      'FEATURE_MAP.md',
      'legacy',
      'legacy.json entries must match FEATURE_MAP.md in order; finish the move and remove both entries.',
    )
  const review = '.claude/skills/above-the-merced-review/SKILL.md'
  const checklist = docBlock(read('AGENTS.md'))
  if (!checklist || (exists(review) && checklist !== docBlock(read(review))))
    fail(review, 'sync', 'Completeness checklist differs; copy the block from AGENTS.md.')
  for (const file of glob(['CLAUDE.md', '{src,tests,scripts,tools}/**/CLAUDE.md']))
    fail(file, 'no-claude-md', 'Move instructions to AGENTS.md and remove CLAUDE.md.')
  const paths = glob('src/**/*')
  const code = paths.filter((file) => !legacy[file])
  const registered = rows(map, 'Features')
  const checkRows = (title, links) => {
    const current = rows(map, title).map(([link, purpose]) => (purpose ? link : ''))
    if (current.join() !== links.join())
      fail(
        'FEATURE_MAP.md',
        'feature-map',
        `List all ${title} paths once, with purpose, in name order: ${links.join(', ')}`,
      )
  }
  checkRows(
    'Features',
    features.map((f) => `[${f}](src/features/${f}/FEATURE.md)`),
  )
  checkRows(
    'Shared code',
    glob('src/core/*.ts').map((file) => `[${file.slice(9, -3)}](${file})`),
  )
  const pitch = exists('src/pitch/open.ts') || code.some((file) => file.startsWith('src/pitch/'))
  checkRows('Composition', pitch ? ['[pitch](src/pitch/FEATURE.md)'] : [])
  if (!exists('src/main.ts')) fail('src/main.ts', 'entry', 'Restore the thin pitch entry.')
  function files(dir) {
    const doc = dir + '/FEATURE.md',
      text = read(doc)
    if (!text) fail(doc, 'anatomy', 'Write FEATURE.md with its summary and ## Files.')
    const listed = [...(text.split('## Files\n')[1] ?? '').matchAll(/^- `([^`]+)`: \S/gm)].map((m) => m[1])
    const actual = code.filter((path) => path.startsWith(dir + '/') && path !== doc)
    for (const path of actual)
      if (!listed.includes(path))
        fail(doc, 'feature-files', `${path} not listed under ## Files. Add a repo-relative path and purpose.`)
    for (const path of listed)
      if (!actual.includes(path) || listed.indexOf(path) !== listed.lastIndexOf(path))
        fail(doc, 'feature-files', `Remove duplicate or stale ${path}.`)
    return text
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#'))
  }
  if (pitch) files('src/pitch')
  for (const [i, name] of features.entries()) {
    const dir = `src/features/${name}`
    if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name)) fail(dir, 'anatomy', 'Use a kebab-case name.')
    if (!exists(dir + '/index.ts'))
      fail(dir, 'anatomy', 'Feature is missing index.ts. Export its public API there.')
    if (!glob(dir + '/tests/*.test.ts').length)
      fail(dir, 'test-placement', 'Add tests/*.test.ts inside the feature.')
    if (files(dir) !== registered[i]?.[1])
      fail(dir, 'feature-map', `Summary for ${name} differs. Copy the first sentence into FEATURE_MAP.md.`)
  }
  const large = []
  for (const file of code) {
    const source = owner(file),
      local = feature(file)
    if (!local && !['pitch', 'core', 'entry'].includes(source))
      fail(file, 'layer', 'Move into a feature, pitch or core; do not recreate legacy files.')
    if (!/\.(ts|css|mjs)$/.test(file)) continue
    const text = read(file)
    if (source === 'core' && !isTest(file) && !exists(`src/core/tests/${file.slice(9, -3)}.test.ts`))
      fail(
        file,
        'test-placement',
        'Core module is missing its matching test file. Add it in src/core/tests/.',
      )
    if (isTest(file) && !file.includes('/tests/'))
      fail(file, 'test-placement', 'Move the test into the owning tests/ directory.')
    if (source === 'entry' && text.trim().split('\n').length > 12)
      fail(file, 'entry', 'Move wiring into src/pitch/.')
    if (text.split('\n').length > 301 && !isTest(file)) large.push(file)
    if (/export\s+(type\s+)?\*/.test(text)) fail(file, 'public-surface', 'Name public exports explicitly.')
    for (const match of text.matchAll(/(?<!:)\/\/[^\n]*|\/\*[\s\S]*?\*\//g)) {
      if (
        !/^\/\* (glsl|@vite-ignore|#__PURE__) \*\/$|^\/\/ (eslint-disable-next-line [\w@/-]+ -- |@ts-expect-error: )\S/.test(
          match[0],
        )
      )
        fail(
          file,
          'comments',
          'Move explanations to FEATURE.md or a test; give narrow suppressions a reason.',
        )
    }
    const imports = ts.preProcessFile(text, true, true).importedFiles
    for (const { fileName: spec } of imports) {
      if (spec.startsWith('@liveblocks/') && local !== 'partners')
        fail(
          file,
          'conventions',
          'Only src/features/partners/ may import @liveblocks. Use the partner interface.',
        )
      if (spec === '@liveblocks/node' && !file.endsWith('/server.ts'))
        fail(file, 'server', 'Keep Liveblocks Node imports in server.ts.')
      if (!spec.startsWith('.')) continue
      const path = join(dirname(file), spec).replace(/\.(js|ts)$/, '')
      const to = feature(path + '/')
      if (!isTest(file) && isTest(path))
        fail(
          file,
          'test-infra',
          'Production code may not import shared test infrastructure. Use core or test-only fixtures.',
        )
      if (isTest(file)) continue
      if (
        (source === 'core' && !path.startsWith('src/core/')) ||
        (local && !/^src\/(core|features)\//.test(path)) ||
        (source === 'entry' && !path.startsWith('src/pitch/'))
      )
        fail(file, 'layer', `Invalid import ${spec}; dependencies point entry → pitch → features → core.`)
      if (path.endsWith('/server') && !file.endsWith('/server.ts'))
        fail(file, 'server', 'Keep server.ts out of the client graph.')
      if (to && to !== local) {
        if (path !== `src/features/${to}` && path !== `src/features/${to}/index`)
          fail(file, 'public-surface', `Import ${to} via its index.ts, not ${spec}.`)
        if (local) graph.get(local)?.add(to)
      }
    }
  }
  const done = new Set()
  function visit(name, trail = []) {
    if (trail.includes(name))
      return fail(
        name,
        'cycle',
        `Feature cycle detected: ${[...trail, name].join(' → ')}. Extract the shared piece.`,
      )
    if (done.has(name)) return
    done.add(name)
    for (const other of graph.get(name) ?? []) visit(other, [...trail, name])
  }
  for (const name of features) visit(name)
  if (mode === '--graph')
    for (const name of args.length ? args : features) {
      const reverse = features.filter((f) => graph.get(f).has(name))
      stdout.write(
        `${name} -> ${[...graph.get(name)].sort().join(', ') || '—'} | used by: ${reverse.join(', ') || '—'}\n`,
      )
    }
  else if (large.length) stdout.write(`size (warn) — consider splitting on change: ${large.join(', ')}\n`)
  if (problems) return 1
  if (!mode) stdout.write(`Structure check passed: ${features.length} features.\n`)
  return 0
}

if (import.meta.main) process.exitCode = main()
