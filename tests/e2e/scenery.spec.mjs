import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

test('the developer clock changes the light live without advancing a frozen climb or stealing arrow keys', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1440,
    900,
    async ({ page, key, state, shot }) => {
      const panel = page.getByRole('region', { name: 'Developer menu' })
      const clock = page.getByRole('slider', { name: 'Time of day' })
      assert.equal(await panel.isVisible(), false)
      await key('p')
      const home = await state()
      assert.equal(home.minutes, 1140)
      assert.equal(await page.locator('#hint').isVisible(), false)
      await key('`')
      assert.ok(await panel.isVisible())
      assert.equal(await clock.inputValue(), '1140')
      assert.match(await panel.innerText(), /1[12] breaths\/min/)
      await shot(`${path}/clock`)
      const light = async (x = 0.35, y = 0.64) =>
        page.evaluate(
          async ([x, y]) => {
            const gl = document.querySelector('canvas').getContext('webgl2')
            await new Promise(requestAnimationFrame)
            const data = new Uint8Array(128 * 128 * 4)
            gl.readPixels(
              gl.drawingBufferWidth * x,
              gl.drawingBufferHeight * y,
              128,
              128,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              data,
            )
            let r = 0,
              g = 0,
              b = 0
            for (let i = 0; i < data.length; i += 4) {
              r += data[i]
              g += data[i + 1]
              b += data[i + 2]
            }
            return { warmth: r / b, luma: g / 16384 }
          },
          [x, y],
        )
      const sunset = await light()
      await clock.fill('720')
      await clock.press('ArrowRight')
      assert.equal((await state()).minutes, 725)
      assert.match(await panel.innerText(), /12:05/)
      const midday = await light()
      await shot(`${path}/midday`)
      await clock.fill('0')
      const night = await light()
      const sky = await light(0.03, 0.83)
      await shot(`${path}/night`)
      const report = JSON.stringify({ sunset, midday, night, sky })
      assert.ok(sunset.warmth > midday.warmth * 1.12 && sunset.luma > 60, report)
      assert.ok(night.luma > 5 && night.luma < 0.65 * midday.luma, report)
      assert.ok(sky.warmth < 0.85 && sky.luma > 5 && sky.luma < 55, report)
      await panel.getByRole('button', { name: 'Golden hour' }).click()
      await key('Escape')
      const end = await state()
      assert.ok(end.free && !end.paused && !(await panel.isVisible()))
      assert.equal(end.time, home.time)
      assert.equal(end.minutes, home.minutes)
      assert.deepEqual(end.hip, home.hip)
      await key('p')
      await key('F2')
      await panel.getByRole('button', { name: 'Close developer menu' }).click()
      assert.equal(await panel.isVisible(), false)
      await page.setViewportSize({ width: 360, height: 640 })
      await key('`')
      const box = await panel.boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= 360)
      await shot(`${path}/clock-narrow`)
      await page.goto(`${process.env.PITCH_URL ?? 'http://127.0.0.1:5173/'}?dev`)
      await panel.waitFor({ state: 'visible' })
      assert.equal(await clock.inputValue(), '1140')
    },
    process.env.PITCH_URL,
  )
})

test('wind moves the valley canopy without blinking in a stationary view', async () => {
  await browserRun(
    1440,
    900,
    async ({ page, seconds }) => {
      await seconds(1.25)
      const changes = await page.evaluate(async () => {
        const gl = document.querySelector('canvas').getContext('webgl2')
        const width = 220,
          height = 520
        let prev = new Uint8Array(width * height * 4),
          next = prev.slice()
        let spikes = 0,
          motion = 0
        for (let i = 0; i <= 24; i++) {
          await new Promise(requestAnimationFrame)
          gl.readPixels(0, 100, width, height, gl.RGBA, gl.UNSIGNED_BYTE, next)
          if (i) {
            for (let j = 1; j < next.length; j += 4) {
              const delta = Math.abs(next[j] - prev[j])
              if (delta) motion++
              if (delta >= 14) spikes++
            }
          }
          ;[prev, next] = [next, prev]
        }
        return { spikes, motion }
      })
      assert.ok(changes.motion > 100, `frozen valley: ${JSON.stringify(changes)}`)
      assert.ok(changes.spikes < 500, `blinking crowns: ${JSON.stringify(changes)}`)
    },
    process.env.PITCH_URL,
  )
})
