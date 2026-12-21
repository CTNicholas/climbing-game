import { spawn } from 'node:child_process'
import { globSync } from 'node:fs'
import { build, createServer, preview } from 'vite'

const [mode, stage, extra] = process.argv.slice(2)
const port = Number(process.env.PORT ?? 0)
if (
  !['dev', 'preview', 'e2e'].includes(mode) ||
  (stage && stage !== 'serve') ||
  extra ||
  !Number.isInteger(port) ||
  port < 0 ||
  port > 65535
) {
  console.error('Usage: [PORT=number] node scripts/local.mjs dev|preview|e2e')
  process.exit(2)
}

function launch(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', env })
    child.once('error', reject)
    child.once('exit', (code) => resolve(code ?? 1))
  })
}

if (stage !== 'serve') {
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (key.includes('LIVEBLOCKS_')) delete env[key]
  process.exitCode = await launch(
    'liveblocks',
    [
      'dev',
      '--no-check',
      '--no-persist',
      '--host',
      '127.0.0.1',
      '--random-port',
      '--cmd',
      `node scripts/local.mjs ${mode} serve`,
    ],
    env,
  )
} else {
  for (const key of Object.keys(process.env)) {
    if (/^(VITE|PUBLIC|NEXT_PUBLIC)_LIVEBLOCKS_/.test(key)) delete process.env[key]
  }
  if (!process.env.LIVEBLOCKS_BASE_URL)
    throw Error('Run through npm run dev:local to start local Liveblocks.')
  const options = { host: process.env.PITCH_HOST ?? '127.0.0.1', port, strictPort: !!port }
  const config = mode === 'e2e' ? { build: { outDir: '.work/e2e-build' } } : {}
  if (mode === 'e2e') await build(config)
  const server =
    mode === 'dev'
      ? await (await createServer({ server: options })).listen()
      : await preview({ ...config, preview: options })
  server.printUrls()
  if (mode === 'e2e') {
    try {
      const env = {
        ...process.env,
        PITCH_URL: server.resolvedUrls.local[0],
        EVIDENCE: process.env.EVIDENCE ?? '.work/e2e',
      }
      process.exitCode = await launch(
        process.execPath,
        ['--test', '--test-concurrency=1', ...globSync('tests/e2e/*.spec.mjs').sort()],
        env,
      )
    } finally {
      await server.close()
    }
  }
}
