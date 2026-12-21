import { defineConfig, type PreviewServer, type ProxyOptions, type ViteDevServer } from 'vite'
import { partnerServer } from './src/features/partners/server.ts'

export default defineConfig(({ command }) => {
  if (command !== 'serve') return {}
  const partners = partnerServer(process.env.LIVEBLOCKS_SECRET_KEY, process.env.LIVEBLOCKS_BASE_URL)
  const proxy: Record<string, ProxyOptions> = {}
  if (partners.target) {
    proxy['^/v8\\?'] = {
      target: partners.target,
      ws: true,
      bypass: (req, res) => (res || !partners.upgrade(req) ? false : undefined),
    }
  }

  function install(server: ViteDevServer | PreviewServer) {
    server.middlewares.use('/api/partners', partners.handle)
    const timer = setInterval(partners.sweep, 15_000).unref()
    server.httpServer?.once('close', () => clearInterval(timer))
  }

  return {
    server: { proxy },
    preview: { proxy },
    plugins: [{ name: 'rope-team', configureServer: install, configurePreviewServer: install }],
  }
})
