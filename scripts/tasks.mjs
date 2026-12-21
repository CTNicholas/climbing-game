import { spawnSync } from 'node:child_process'
import { existsSync, globSync, statSync } from 'node:fs'
import { relative, resolve } from 'node:path'

export function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

export function tests(dir = '') {
  return globSync(['src/**/tests/*.test.ts', 'tests/**/*.test.ts', 'scripts/tests/*.test.mjs'])
    .filter((path) => !dir || path.startsWith(dir + '/') || path === dir)
    .sort()
}

function usage() {
  console.error('Usage: node scripts/tasks.mjs test|coverage [feature] | check <feature|path> | fix [path]')
  process.exit(2)
}

if (import.meta.main) {
  const [task, arg, extra] = process.argv.slice(2)
  if (extra || !['check', 'test', 'coverage', 'fix'].includes(task) || (!arg && task === 'check')) usage()
  const path = relative(process.cwd(), resolve(arg ?? '.')) || '.'
  const dir =
    existsSync(`src/features/${path}`) && !path.includes('/') && path !== '.' ? `src/features/${path}` : path
  if (/^(-|\.\.|node_modules|\.git)/.test(dir) || !existsSync(dir)) usage()
  const scope = dir.match(/^src\/(features\/[^/]+|core|pitch)\b/)?.[0] ?? dir
  if (task === 'fix') {
    if (statSync(dir).isDirectory() || /\.[cm]?[jt]s$/.test(dir))
      run('eslint', ['--fix', '--max-warnings', '0', dir])
    run('prettier', ['--write', '--ignore-unknown', dir])
  } else {
    const files = tests(['.', 'src/pitch', 'src/main.ts'].includes(scope) ? '' : scope)
    if (!files.length) usage()
    if (task === 'check') {
      run('prettier', ['--check', scope])
      run('eslint', [scope, '--max-warnings', '0'])
      run(process.execPath, ['scripts/structure.mjs'])
      run('tsc', ['--noEmit'])
    }
    const flags =
      task === 'coverage'
        ? [
            '--experimental-test-coverage',
            '--test-coverage-include=src/**/*.ts',
            '--test-coverage-exclude=**/tests/**',
          ]
        : []
    run(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=spec', ...flags, ...files])
  }
}
