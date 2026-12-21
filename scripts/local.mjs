import { spawn } from 'node:child_process'
import { globSync } from 'node:fs'
import { build, createServer, preview } from 'vite'

const [mode, stage, extra] = process.argv.slice(2)
const diagnostics = mode === 'perf' || mode === 'profile'
const exercise = diagnostics || mode === 'e2e'
const port = Number(process.env.PORT ?? 0)
if (
  (!exercise && mode !== 'dev' && mode !== 'preview') ||
  (stage && stage !== 'serve') ||
  extra ||
  !Number.isInteger(port) ||
  port < 0 ||
  port > 65535
) {
  console.error('Usage: [PORT=number] node scripts/local.mjs dev|preview|e2e|perf|profile')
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
  const host = diagnostics ? '127.0.0.1' : (process.env.PITCH_HOST ?? '127.0.0.1')
  const options = { host, port, strictPort: !!port }
  const config = exercise ? { build: { outDir: `.work/${mode}-build` } } : {}
  if (exercise) {
    const plugins = mode === 'profile' ? [(await import('../tools/profile-browser.mjs')).profilePlugin()] : []
    await build({ ...config, plugins })
  }
  const server =
    mode === 'dev'
      ? await (await createServer({ server: options })).listen()
      : await preview({ ...config, preview: options })
  server.printUrls()
  if (exercise) {
    try {
      const env = {
        ...process.env,
        PITCH_URL: server.resolvedUrls.local[0],
        EVIDENCE: process.env.EVIDENCE ?? `.work/${mode}`,
      }
      const args = ['--test', '--test-concurrency=1']
      if (mode === 'profile') process.exitCode = await launch(process.execPath, ['tools/profile.mjs'], env)
      else {
        const files =
          mode === 'perf' ? ['tests/e2e/performance.spec.mjs'] : globSync('tests/e2e/*.spec.mjs').sort()
        process.exitCode = await launch(process.execPath, [...args, ...files], env)
      }
    } finally {
      await server.close()
    }
  }
}
