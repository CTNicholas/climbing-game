import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { browserRun, wallURL } from '../../tools/views.mjs'

test('F2 loads only the selected relief and mineral map on the harder faces', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1440,
    900,
    async ({ page, state, key, seconds, shot }) => {
      const original = (await state()).limbs
      let current = 'rift'
      for (const [face, label] of [
        ['sundial', 'Sundial Arête'],
        ['needle', 'Needle Gate'],
        ['switchback', 'Switchback'],
        ['glass', 'Pale Glass'],
        ['book', 'Black Book'],
        ['seam', 'Golden Seam'],
      ]) {
        await key('F2')
        const menu = page.getByRole('combobox', { name: 'Rock face' })
        assert.equal(await menu.inputValue(), current)
        await menu.selectOption({ label })
        await page.getByRole('button', { name: 'Start here' }).click()
        await page.waitForURL((url) => url.searchParams.get('wall') === face)
        await page.waitForFunction(() => window.pitch?.read().time > 0.85)
        const files = await page.evaluate(() =>
          performance
            .getEntriesByType('resource')
            .map((entry) => new URL(entry.name).pathname.split('/').at(-1))
            .filter((file) =>
              /^(rift|pillar|sundial|needle|switchback|glass|book|seam)(-weather\.webp|\.bin)$|^quartz\.webp$/.test(
                file,
              ),
            ),
        )
        assert.deepEqual(files.sort(), [`${face}-weather.webp`, `${face}.bin`])
        const start = await state()
        assert.ok(start.limbs.every((limb) => limb.on))
        assert.ok(start.limbs.some((limb, i) => Math.abs(limb.tip[2] - original[i].tip[2]) > 0.05))
        await shot(`${path}/${face}-follow`)
        await page.keyboard.down('Tab')
        await seconds(0.85)
        await shot(`${path}/${face}-survey`)
        await page.keyboard.up('Tab')
        await key('h')
        assert.ok(await page.getByRole('dialog', { name: label }).isVisible())
        await key('h')
        current = face
      }
    },
    process.env.PITCH_URL,
  )
})

test('each vegetation slider changes the selected patch of granite without repainting the opposite bank', async () => {
  await browserRun(
    1440,
    900,
    async ({ page, key, seconds }) => {
      await key('c')
      await seconds(0.9)
      await key('p')
      const sliders = ['Lichen', 'Moss', 'Grass']
      const sample = async (selected) => {
        await key('F2')
        const editor = page.locator('#vegetation')
        if (!(await editor.evaluate((node) => node.open))) await editor.locator('summary').click()
        for (const name of sliders) {
          await editor.getByRole('slider', { name }).fill(name === selected ? '1' : '0')
        }
        await key('F2')
        await page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        )
        return sharp(await page.screenshot())
          .removeAlpha()
          .raw()
          .toBuffer()
      }
      const bare = await sample(null)
      for (const name of sliders) {
        const frame = await sample(name)
        const change = (left, right) => {
          let count = 0
          for (let y = 270; y < 817; y++) {
            for (let x = left; x < right; x++) {
              const p = (y * 1440 + x) * 3
              if (
                Math.abs(frame[p] - bare[p]) +
                  Math.abs(frame[p + 1] - bare[p + 1]) +
                  Math.abs(frame[p + 2] - bare[p + 2]) >
                42
              )
                count++
            }
          }
          return count
        }
        const right = change(565, 1390)
        const left = change(120, 450)
        assert.ok(
          right > (name === 'Grass' ? 160 : 1400) && left < right * 0.05,
          `${name}: ${right} near, ${left} opposite`,
        )
      }
    },
    wallURL('rift'),
  )
})

test('F2 loads Copper Rift on its own, with a sunlit fin and detail in the sheltered rock', async () => {
  await browserRun(
    1440,
    900,
    async ({ page, state, key, seconds, shot }) => {
      const path = process.env.EVIDENCE ?? '.work/e2e'
      const relief = (await state()).limbs.map((limb) => limb.tip[2])
      await key('F2')
      const menu = page.getByRole('combobox', { name: 'Rock face' })
      assert.equal(await menu.inputValue(), 'pillar')
      await menu.selectOption({ label: 'Copper Rift' })
      await page.getByRole('button', { name: 'Start here' }).click()
      await page.waitForURL((url) => url.searchParams.get('wall') === 'rift')
      await page.waitForFunction(() => window.pitch?.read().time > 0.85)
      const files = await page.evaluate(() =>
        performance
          .getEntriesByType('resource')
          .map((entry) => new URL(entry.name).pathname.split('/').at(-1)),
      )
      assert.ok(files.includes('rift.bin') && !files.includes('pillar.bin'))
      const start = await state()
      assert.ok(start.limbs.every((limb) => limb.on))
      assert.ok(start.limbs.some((limb, i) => Math.abs(limb.tip[2] - relief[i]) > 0.05))
      await shot(`${path}/rift-follow`)
      await key('c')
      await seconds(0.85)
      await shot(`${path}/rift-front`)
      await page.keyboard.down('Tab')
      await seconds(0.8)
      await shot(`${path}/rift-survey`)
      const strip = await sharp(await page.screenshot({ clip: { x: 1160, y: 280, width: 210, height: 145 } }))
        .greyscale()
        .raw()
        .toBuffer()
      let cutoff = 0
      for (let row = 0; row < 110; row++) {
        let line = 0
        for (let x = 0; x < 210; x++) {
          const at = (row + Math.round(0.11 * x)) * 210 + x
          line += strip[at] - strip[at + 210 * 5]
        }
        cutoff = Math.max(cutoff, line / 210)
      }
      assert.ok(cutoff < 19, `a straight shadow-map cutoff darkened the bank by ${cutoff}`)
      await page.keyboard.up('Tab')
      await seconds(0.75)
      const sample = async () => {
        const [x, y] = await page.evaluate(() => window.pitch.project(1.09, 1.41))
        const clip = { x: Math.round(x - 105), y: Math.round(y - 140), width: 210, height: 280 }
        const frame = await page.screenshot({ clip })
        const { channels } = await sharp(frame).stats()
        const pixels = await sharp(frame).greyscale().raw().toBuffer()
        const light = [0, 0]
        let fine = 0
        for (let i = 1; i < pixels.length - 1; i++) {
          if (pixels[i] < 70) light[0]++
          if (pixels[i] > 135) light[1]++
          fine += Math.min(26, Math.abs(pixels[i] - (pixels[i - 1] + pixels[i + 1]) / 2))
        }
        return { light, grain: fine / pixels.length, warmth: channels[0].mean - channels[2].mean }
      }
      const sunset = await sample()
      assert.ok(sunset.light.every((n) => n > 800) && sunset.grain > 3.2, JSON.stringify(sunset))
      await key('F2')
      await page.getByRole('slider', { name: 'Time of day' }).fill('780')
      await key('Escape')
      await seconds(0.3)
      const day = await sample()
      assert.ok(day.grain > 3.2 && sunset.warmth > day.warmth + 6, JSON.stringify({ day, sunset }))
      const frame = sharp(await page.screenshot())
      const value = async (x) => {
        const [u, v] = await page.evaluate((x) => window.pitch.project(x, 2.087), x)
        const patch = { left: Math.round(u - 12), top: Math.round(v - 11), width: 24, height: 22 }
        const pixels = await frame.clone().extract(patch).greyscale().raw().toBuffer()
        return pixels.reduce((a, b) => a + b, 0) / pixels.length
      }
      const knob = await value(0.31)
      const surround = ((await value(0.095)) + (await value(0.43))) / 2
      assert.ok(knob < 0.85 * surround, `dark knob ${knob} against granite ${surround}`)
      const bank = await frame
        .clone()
        .extract({ left: 990, top: 100, width: 305, height: 510 })
        .removeAlpha()
        .raw()
        .toBuffer()
      let ochre = 0
      for (let i = 0; i < bank.length; i += 3) {
        if (bank[i] - bank[i + 2] > 30 && bank[i + 1] - bank[i + 2] > 9) ochre++
      }
      assert.ok(ochre > 450 && ochre < (0.22 * bank.length) / 3, `${ochre} ochre pixels in neutral daylight`)
      assert.ok(files.includes('rift-weather.webp') && !files.includes('quartz.webp'))
      await shot(`${path}/rift-noon`)
      await key('h')
      assert.ok(await page.getByRole('dialog', { name: 'Copper Rift' }).isVisible())
    },
    wallURL('pillar'),
  )
})

test('two steps put the dark knob on Copper Rift within reach of a mouse drag', async () => {
  await browserRun(
    1440,
    900,
    async ({ page, key, seconds, state, shot }) => {
      const project = (x, y) => page.evaluate(([x, y]) => window.pitch.project(x, y), [x, y])
      await key('c')
      await seconds(0.85)
      const original = (await state()).limbs[1].tip
      for (const [i, x, y] of [
        [2, -0.35, 0.46],
        [3, 0.51, 0.65],
        [0, -0.182, 1.948],
        [1, 0.31, 2.145],
      ]) {
        const limb = (await state()).limbs[i]
        const [fromX, fromY] = await project(...limb.tip)
        const [toX, toY] = await project(x, y)
        await page.mouse.move(fromX, fromY)
        await page.mouse.down()
        await page.mouse.move(toX, toY, { steps: 16 })
        await seconds(0.2)
        await page.mouse.up()
        await seconds(0.68)
        const { on, tip } = (await state()).limbs[i]
        assert.ok(on && Math.hypot(tip[0] - x, tip[1] - y) < 0.02, `limb ${i} missed ${x}, ${y} at ${tip}`)
      }
      const landed = await state()
      assert.equal(landed.moves, 4)
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/rift-knob`)
      const [x, y, z] = landed.limbs[1].tip
      const [u, v] = await project(x, y)
      await page.mouse.click(u, v, { button: 'right' })
      await seconds(0.45)
      const { live, limbs } = await state()
      assert.equal(live, 1)
      const hand = limbs[1]
      assert.ok(!hand.on && !hand.touching && !hand.load)
      assert.ok(Math.hypot(hand.tip[0] - x, hand.tip[1] - y) < 0.005 && hand.tip[2] > z + 0.012)
      await page.mouse.click(u, v, { button: 'right' })
      await seconds(0.85)
      const undone = await state()
      assert.ok(undone.limbs[1].on && undone.live === null && undone.moves === 3)
      assert.deepEqual(undone.limbs[1].tip, original)
      assert.equal(await page.getByRole('img', { name: /hold/i }).isVisible(), false)
    },
    process.env.PITCH_URL,
  )
})

test('fine crystals read at playing distance across sunlit and shaded pieces of Split Pillar', async () => {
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
    wallURL('pillar'),
  )
})

test('Sunward Flake retains grain and a darker split in golden light and reads grey by day', async () => {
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
    wallURL('sunward'),
  )
})
