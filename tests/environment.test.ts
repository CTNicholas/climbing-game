import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createServer } from 'vite'
import config from '../vite.config'

test('Vite reads the hosted room key without exposing it to local multiplayer or the client', async () => {
  const root = mkdtempSync(join(tmpdir(), 'pitch-env-'))
  const cwd = process.cwd()
  const env = process.env
  try {
    process.chdir(root)
    process.env = { ...env }
    delete process.env.LIVEBLOCKS_SECRET_KEY
    delete process.env.LIVEBLOCKS_BASE_URL
    writeFileSync('.env.local', 'LIVEBLOCKS_SECRET_KEY=sk_test_example\n')
    assert.ok(typeof config === 'function')
    for (const local of [false, true]) {
      if (local) process.env.LIVEBLOCKS_BASE_URL = 'http://127.0.0.1:5174'
      const settings = await config({ command: 'serve', mode: 'development' })
      const server = await createServer({
        ...settings,
        configFile: false,
        server: { ...settings.server, middlewareMode: true, watch: null, hmr: false },
        optimizeDeps: { noDiscovery: true },
      })
      try {
        assert.equal(server.config.env.LIVEBLOCKS_SECRET_KEY, undefined)
        const req = new IncomingMessage(new Socket())
        req.url = '/api/partners/'
        req.method = 'GET'
        req.headers = { host: 'localhost', origin: 'http://localhost' }
        const res = new ServerResponse(req)
        server.middlewares(req, res)
        assert.equal(res.statusCode, local ? 503 : 405)
      } finally {
        await server.close()
      }
    }
  } finally {
    process.env = env
    process.chdir(cwd)
    rmSync(root, { recursive: true, force: true })
  }
})
