import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { browserRun } from '../../tools/views.mjs'

test('fine crystals read at playing distance across sunlit and shaded pieces of Split Pillar', async () => {
  const url = new URL(process.env.PITCH_URL ?? 'http://127.0.0.1:5173/')
  url.searchParams.set('wall', 'pillar')
  await browserRun(
    1440,
    900,
    async ({ page, key, seconds, shot }) => {
      await key('c')
      await seconds(0.85)
      await key('p')
      const frame = sharp(await page.screenshot()).greyscale()
      const samples = [
        [-0.85, 1.53],
        [0.52, 1.92],
        [0.85, 0.64],
        [1.18, 1.36],
        [0.26, 2.07],
        [-0.28, 1.79],
      ]
      const detail = []
      for (const sample of samples) {
        const [x, y] = await page.evaluate(([x, y]) => window.pitch.project(x, y), sample)
        const clip = { left: Math.round(x - 48), top: Math.round(y - 48), width: 96, height: 96 }
        const a = await frame.clone().extract(clip).raw().toBuffer()
        let contrast = 0
        for (let j = 1; j < 95; j++) {
          for (let i = 1; i < 95; i++) {
            const k = j * 96 + i
            const local = (a[k - 1] + a[k + 1] + a[k - 96] + a[k + 96]) / 4
            contrast += Math.min(24, Math.abs(a[k] - local))
          }
        }
        detail.push(contrast / (94 * 94))
      }
      const average = detail.reduce((sum, value) => sum + value) / detail.length
      assert.ok(average > 5.25 && average < 11, JSON.stringify({ detail, average }))
      await key('p')
      await seconds(0.3)
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/pillar-front`)
    },
    url.href,
  )
})

test('the opening granite retains grain and a darker split in golden light and reads grey by day', async () => {
  await browserRun(
    1440,
    900,
    async ({ page, key, seconds }) => {
      await seconds(0.5)
      const patch = async (x, y, size) => {
        const [u, v] = await page.evaluate(([x, y]) => window.pitch.project(x, y), [x, y])
        const clip = { x: Math.round(u - size / 2), y: Math.round(v - size / 2), width: size, height: size }
        const { channels } = await sharp(await page.screenshot({ clip })).stats()
        const [red, green, blue] = channels
        return { light: green.mean, tint: Math.abs(red.mean - blue.mean), grain: green.stdev }
      }
      for (const golden of [true, false]) {
        if (!golden) {
          await key('F2')
          await page.getByRole('slider', { name: 'Time of day' }).fill('930')
          await key('Escape')
          await seconds(0.2)
        }
        const faces = [await patch(-1.045, 1.18, 84), await patch(1.14, 1.7, 84), await patch(1.19, 1.15, 84)]
        const split = await patch(-0.68, 1.26, 22)
        const mean = (key) => faces.reduce((sum, patch) => sum + patch[key], 0) / faces.length
        const report = JSON.stringify({ golden, faces, split })
        if (golden) assert.ok(mean('tint') > mean('light') * 0.11, report)
        else assert.ok(mean('tint') < mean('light') * 0.11, report)
        assert.ok(mean('grain') > 7 && mean('grain') < 29, report)
        assert.ok(split.light < faces[0].light * 0.82, report)
      }
    },
    process.env.PITCH_URL,
  )
})
