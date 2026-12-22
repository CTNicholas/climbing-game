// Inspect the real browser, not an export camera. Pass another URL to check a
// Vite preview of the compiled game. Set CHROME_PATH for nonstandard installs.
import { chromium } from 'playwright'

export function wallURL(face, base = process.env.PITCH_URL ?? 'http://127.0.0.1:5173/') {
  const url = new URL(base)
  url.searchParams.set('wall', face)
  return url.href
}

export async function browserRun(
  width,
  height,
  fn,
  url = 'http://127.0.0.1:5173/',
  deviceScaleFactor = 1,
  init,
) {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    headless: true,
  })
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor })
    const errors = []
    const warnings = new Set()
    page.on('pageerror', (e) => {
      errors.push(e)
      console.error(e)
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error' || (msg.type() === 'warning' && !warnings.has(msg.text())))
        console.error(msg.text())
      if (msg.type() === 'warning') warnings.add(msg.text())
      if (msg.type() === 'error') errors.push(msg.text())
    })
    const inspected = new URL(url)
    inspected.searchParams.set('inspect', '')
    if (init) await page.addInitScript(init)
    await page.goto(inspected.href)
    await page.waitForFunction(() => window.pitch?.read().time > 0.77, {}, { timeout: 45000 })
    const state = () => page.evaluate(() => window.pitch.read())
    const shot = (name) => page.screenshot({ path: name + '.jpg', quality: 94, type: 'jpeg' })
    const seconds = async (n) => {
      const target = (await state()).time + n
      await page.waitForFunction((t) => window.pitch.read().time >= t, target)
    }
    const key = (code) => page.keyboard.press(code)
    const drag = async (x, y, dx, dy, button = 'right', steps = 10) => {
      await page.mouse.move(x, y)
      await page.mouse.down({ button })
      await page.mouse.move(x + dx, y + dy, { steps })
      await page.mouse.up({ button })
    }
    await fn({ page, state, shot, seconds, key, drag })
    if (errors.length) throw new Error(`${errors.length} browser errors`)
  } finally {
    await browser.close()
  }
}

if (import.meta.main) {
  const path = process.argv[2] ?? '.work/first'
  const w = +(process.env.WIDTH ?? 1440),
    h = +(process.env.HEIGHT ?? 810)
  await browserRun(
    w,
    h,
    async ({ page, shot, seconds, state, key }) => {
      await shot(`${path}/start`)
      console.log(
        'renderer',
        await page.evaluate(() => {
          const gl = document.querySelector('canvas').getContext('webgl2')
          return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
        }),
      )
      const s = await state()
      console.log(
        s.size,
        s.calls,
        s.triangles,
        s.status,
        s.tension,
        s.eye,
        s.hip,
        s.limbs.map((l) => l.pixel),
      )
      await page.keyboard.down('Space')
      await key('w')
      await page.keyboard.up('Space')
      await key('Escape')
      await seconds(0.55)
      await shot(`${path}/wall`)
      await key('c')
      await seconds(0.65)
      await shot(`${path}/front`)
      await key('v')
      await seconds(0.19)
      await shot(`${path}/contact`)
      await key('v')
      await page.keyboard.down('Tab')
      await seconds(0.65)
      await shot(`${path}/survey`)
      await page.keyboard.up('Tab')
      await key('r')
      await seconds(0.65)
      await key('x')
      await seconds(1.5)
      await shot(`${path}/catch`)
      const last = await state()
      const times = last.frames.sort((a, b) => a - b)
      console.log(
        last.status,
        last.tension,
        last.hip,
        last.size,
        [0.5, 0.95, 1].map((f) => times[Math.ceil(times.length * f) - 1]),
      )
    },
    process.argv[3],
  )
}
