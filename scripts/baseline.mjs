import { spawnSync } from 'node:child_process'
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { format, resolveConfig } from 'prettier'
import ts from 'typescript'
import { tests } from './tasks.mjs'

const path = 'tests/baseline.json'
const [flag, extra] = process.argv.slice(2)
if ((flag && flag !== '--check') || extra) {
  console.error('Usage: npm run test:baseline [-- --check]')
  process.exit(2)
}
const files = tests()
const browser = globSync('tests/e2e/*.spec.mjs')
const saved = JSON.parse(readFileSync(path, 'utf8'))
let cases = 0
for (const file of [...files, ...browser]) {
  const ast = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest)
  function visit(node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(ast)
      if (/^(test|it|describe)\.(skip|todo|only)$/.test(callee))
        throw Error(`${file}: remove ${callee} before checking`)
      if (browser.includes(file) && callee === 'test') cases++
    }
    ts.forEachChild(node, visit)
  }
  visit(ast)
}
const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=tap', ...files], {
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
})
const count = (label) => Number(result.stdout.match(new RegExp(`^# ${label} (\\d+)$`, 'm'))?.[1])
if (result.status !== 0 || !count('pass') || count('pass') !== count('tests')) {
  console.error(result.stdout, result.stderr, 'Run npm test and resolve failed or skipped tests.')
  process.exit(1)
}
const now = {
  node: { files: files.length, tests: count('pass') },
  playwright: { files: browser.length, tests: cases },
}
let grew = false
for (const [runner, counts] of Object.entries(now)) {
  console.log(
    `${runner}: ${counts.tests} tests in ${counts.files} files${runner === 'node' ? ' passed' : ' discovered (run npm run e2e)'}`,
  )
  for (const key of ['tests', 'files']) {
    if (counts[key] < saved[runner][key])
      throw Error(
        `${runner} ${key} dropped from ${saved[runner][key]} to ${counts[key]}. Restore missing tests or files.`,
      )
    if (counts[key] > saved[runner][key]) grew = true
  }
}
if (grew) {
  if (process.env.CI === 'true' || process.env.CI === '1' || flag)
    throw Error(`Test baseline stale. Run npm run test:baseline locally and commit ${path}.`)
  writeFileSync(path, await format(JSON.stringify(now), { ...(await resolveConfig(path)), filepath: path }))
  console.log(`Raised ${path}; commit it with the new tests.`)
}
