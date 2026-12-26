import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

test('choose a start, restart there and climb a different face without adding an on-wall HUD', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1440,
    900,
    async ({ page, key, state, seconds, shot }) => {
      const panel = page.getByRole('region', { name: 'Developer menu' })
      const wall = panel.getByRole('combobox', { name: 'Rock face' })
      const start = panel.getByRole('button', { name: 'Start here' })
      const upper = panel.getByRole('radio', { name: 'Upper left' })
      const middle = panel.getByRole('radio', { name: 'Middle right' })
      const initial = await state()
      assert.equal(await page.locator('#route').textContent(), 'Copper Rift')
      assert.ok(
        await page.evaluate(() =>
          performance.getEntriesByType('resource').some((r) => r.name.endsWith('/rift.bin')),
        ),
      )
      await key('F2')
      assert.ok(await panel.getByRole('radio', { name: 'Lower right' }).isChecked({ timeout: 2000 }))
      assert.equal(await wall.inputValue(), 'rift')
      await panel.getByRole('slider').fill('840')
      await upper.check()
      await shot(`${path}/choose-start`)
      assert.deepEqual((await state()).limbs[0].tip, initial.limbs[0].tip)
      await start.click()
      await seconds(0.7)
      assert.ok(!(await panel.isVisible()))
      const high = await state()
      assert.ok(high.hip[0] < -0.75 && high.hip[1] > 2.9 && high.limbs.every((c) => c.on))
      assert.equal(high.minutes, 840)
      assert.equal(new URL(page.url()).searchParams.get('start'), 'upper-left')
      await key('x')
      await seconds(1.4)
      assert.ok((await state()).falls > 0)
      await key('r')
      await seconds(0.6)
      const back = await state()
      assert.equal(back.falls + back.moves + back.gear.length, 0)
      assert.deepEqual(
        back.limbs.map((c) => c.tip),
        high.limbs.map((c) => c.tip),
      )
      await key('F2')
      assert.ok(await upper.isChecked())
      await wall.selectOption('sunward')
      await panel.getByRole('radio', { name: 'Lower right' }).check()
      await start.click()
      await page.waitForURL((url) => url.searchParams.get('wall') === 'sunward')
      await page.waitForFunction(() => window.pitch?.read().time > 0.8)
      const sunward = await state()
      assert.equal(await page.locator('#route').textContent(), 'Sunward Flake')
      assert.ok(sunward.limbs.every((c) => c.on) && initial.hip[2] > sunward.hip[2] + 0.13)
      await key('F2')
      assert.equal(await wall.inputValue(), 'sunward')
      await wall.selectOption('pillar')
      await middle.check()
      await start.click()
      await page.waitForURL((url) => url.searchParams.get('wall') === 'pillar')
      await page.waitForFunction(() => window.pitch?.read().time > 0.8)
      const moved = await state()
      assert.ok(moved.hip[0] > -0.2 && moved.hip[1] > 1.7 && moved.hip[1] < 2.35)
      assert.ok(moved.limbs.every((c) => c.on))
      assert.equal(moved.status, 'climbing')
      assert.equal(moved.moves, 0)
      assert.ok(!(await panel.isVisible()))
      assert.ok(await page.getByLabel(/Above the Merced climbing game/).isVisible())
      await shot(`${path}/pillar-middle`)
      await key('h')
      assert.ok(await page.getByRole('dialog', { name: 'Split Pillar' }).isVisible())
      await page.getByRole('button', { name: 'Resume' }).click()
      await key('`')
      assert.equal(await wall.inputValue(), 'pillar')
      assert.ok(await middle.isChecked())
      await panel.getByRole('radio', { name: 'Lower right' }).check()
      await start.click()
      await seconds(0.8)
      const base = await state()
      assert.ok(base.limbs.every((c) => c.on))
      assert.ok(base.hip[1] < 1 && base.hip[2] > sunward.hip[2] + 0.13)
      const { tip, pixel } = base.limbs[2]
      const [toeX, toeY] = await page.evaluate((p) => window.pitch.project(...p), tip)
      const [u, v] = await page.evaluate(() => window.pitch.project(-0.4, 0.47))
      const x = pixel[0] + 9
      const y = pixel[1] - 7
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + u - toeX, y + v - toeY, { steps: 6 })
      await page.mouse.up()
      await seconds(0.75)
      const step = await state()
      const [placedX, placedY] = step.limbs[2].tip
      assert.ok(step.limbs[2].on && Math.hypot(placedX + 0.4, placedY - 0.47) < 0.015)
      assert.equal(step.moves, 1)
    },
    process.env.PITCH_URL,
  )
})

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
      await panel.getByText(/breaths\/min/).waitFor({ timeout: 2000 })
      assert.match(await panel.innerText(), /1[12] breaths\/min/)
      await shot(`${path}/clock`)
      const light = async (x = 0.58, y = 0.7) =>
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
