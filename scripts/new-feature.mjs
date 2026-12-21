import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const [name, summary, extra] = process.argv.slice(2)
if (
  !name ||
  !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(name) ||
  ['core', 'main', 'tests', 'pitch', 'features'].includes(name) ||
  !summary?.trim() ||
  /[\r\n|`]/.test(summary) ||
  extra
) {
  console.error("Usage: npm run new:feature -- <kebab-name> 'What a player can do.'")
  process.exit(2)
}
const root = `src/features/${name}`
const map = readFileSync('FEATURE_MAP.md', 'utf8')
if (existsSync(root) || map.includes(`](${root}/`))
  throw Error(`Already exists: ${root}. Edit its FEATURE.md instead.`)
const lines = map.split('\n')
const start = lines.findIndex((line) => line.startsWith('| Feature ')) + 2
if (start < 2 || !lines[start - 1].startsWith('|'))
  throw Error('Restore the Features table in FEATURE_MAP.md.')
let index = start
while (lines[index]?.startsWith('|') && lines[index].match(/\[([^\]]+)\]/)?.[1] < name) index++
lines.splice(index, 0, `| [${name}](${root}/FEATURE.md) | ${summary.trim()} | |`)
const id = name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase()) + 'Id'
const contents = {
  [`${root}/index.ts`]: `export {${id}} from './${name}'\n`,
  [`${root}/${name}.ts`]: `export const ${id}='${name}'\n`,
  [`${root}/tests/${name}.test.ts`]: `import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport {${id}} from '../${name}'\n\ntest('${name} has a stable identifier',()=>assert.equal(${id},'${name}'))\n`,
  [`${root}/FEATURE.md`]: `# ${name}\n\n${summary.trim()}\n\n## Files\n\n- \`${root}/index.ts\`: Public exports.\n- \`${root}/${name}.ts\`: Stable feature identifier.\n- \`${root}/tests/${name}.test.ts\`: Verify the identifier.\n`,
  'FEATURE_MAP.md': lines.join('\n'),
}
mkdirSync(root + '/tests', { recursive: true })
for (const [file, text] of Object.entries(contents)) {
  writeFileSync(file, text)
  execFileSync(process.execPath, ['scripts/format-changed.mjs', file], { stdio: 'inherit' })
}
console.log(
  `Replace the example identifier with your first tested behaviour. Run npm run check:feature -- ${name}.`,
)
