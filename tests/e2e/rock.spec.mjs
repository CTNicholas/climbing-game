import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { browserRun } from '../../tools/views.mjs'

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
