import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { browserRun } from '../../tools/views.mjs'

test('the opening granite reads as grey slabs with visible grain and a darker split', async () => {
  await browserRun(
    1440,
    900,
    async ({ page, seconds }) => {
      await seconds(0.5)
      const patch = async (x, y, size) => {
        const [u, v] = await page.evaluate(([x, y]) => window.pitch.project(x, y), [x, y])
        const clip = { x: Math.round(u - size / 2), y: Math.round(v - size / 2), width: size, height: size }
        const { channels } = await sharp(await page.screenshot({ clip })).stats()
        const [red, green, blue] = channels
        return { light: green.mean, tint: Math.abs(red.mean - blue.mean), grain: green.stdev }
      }
      const faces = [await patch(-1.045, 1.18, 84), await patch(1.14, 1.7, 84), await patch(1.19, 1.15, 84)]
      const split = await patch(-0.68, 1.26, 22)
      const mean = (key) => faces.reduce((sum, patch) => sum + patch[key], 0) / faces.length
      const report = JSON.stringify({ faces, split })
      assert.ok(mean('tint') < mean('light') * 0.11, report)
      assert.ok(mean('grain') > 7 && mean('grain') < 29, report)
      assert.ok(split.light < faces[0].light * 0.82, report)
    },
    process.env.PITCH_URL,
  )
})
