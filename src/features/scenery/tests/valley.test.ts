import assert from 'node:assert/strict'
import test from 'node:test'
import { spawnSync } from 'node:child_process'
import { accessSync, constants } from 'node:fs'
import { resolve } from 'node:path'

const cwd = process.cwd()

test('valley fixture assets exist', () => {
  for (const path of [
    'public/valley/sierra.bin',
    'public/valley/merced.webp',
    'public/valley/crowns.webp',
    'public/valley/granite.webp',
  ]) {
    accessSync(resolve(cwd, path), constants.R_OK)
  }
})

test('valley check script validates packed terrain and trees', { timeout: 120000 }, () => {
  const result = spawnSync(process.execPath, ['--import', 'tsx', 'tools/valley/check.mjs'], {
    cwd,
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stderr || 'expected tools/valley/check.mjs to pass')
  assert.match(result.stdout, /trees/)
  assert.match(result.stdout, /defaultCameraDrawCalls/)
})
