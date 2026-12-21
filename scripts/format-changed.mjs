import { existsSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { format, getFileInfo, resolveConfig } from 'prettier'

const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)))

async function run() {
  const arg = process.argv[2]
  const payload = arg ? {} : JSON.parse(readFileSync(0, 'utf8'))
  const file = arg ?? payload.tool_input?.file_path ?? payload.file_path
  if (typeof file !== 'string' || !file || process.argv.length > 3)
    throw new Error('Usage: node scripts/format-changed.mjs <path> or hook JSON on stdin')
  const base = process.env.CLAUDE_PROJECT_DIR ?? payload.workspace_roots?.[0] ?? root
  const target = resolve(base, file)
  if (!existsSync(target)) return
  const path = realpathSync(target)
  const local = relative(root, path)
  if (local.startsWith('..') || local.startsWith('.git/') || !statSync(path).isFile()) return
  const info = await getFileInfo(path, {
    ignorePath: ['.prettierignore', '.gitignore'].map((p) => resolve(root, p)),
  })
  if (!info.inferredParser || info.ignored) return
  const before = readFileSync(path, 'utf8')
  const after = await format(before, { ...(await resolveConfig(path)), filepath: path })
  if (before !== after && readFileSync(path, 'utf8') === before) writeFileSync(path, after)
  console.log(`Format checked: ${local}`)
}

run().catch((error) => console.warn(`Format deferred: ${error.message.split('\n')[0]}. Run npm run fix.`))
