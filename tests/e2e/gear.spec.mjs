import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun, wallURL } from '../../tools/views.mjs'

async function slotLight(samples) {
  await new Promise(requestAnimationFrame)
  const gl = document.querySelector('canvas').getContext('webgl2')
  return samples.map(([x, y]) => {
    const [u, v] = window.pitch.project(x, y)
    const pixels = new Uint8Array(64 * 28 * 4)
    gl.readPixels(
      Math.round(u) - 32,
      innerHeight - Math.round(v) - 14,
      64,
      28,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixels,
    )
    return Array.from(pixels.filter((_, i) => i % 4 === 1))
  })
}

function checkGlow(dark, lit) {
  const brighter = (i) => lit[i].filter((v, k) => v - dark[i][k] > 18).length
  assert.ok(brighter(0) > 220 && brighter(1) < 35, `crack: ${brighter(0)}, plain stone: ${brighter(1)}`)
  const columns = new Uint8Array(64)
  lit[0].forEach((v, k) => {
    if (v - dark[0][k] > 75) columns[k % 64]++
  })
  const width = columns.filter((height) => height >= 2).length
  assert.ok(width >= 34, `only ${width} pixels of crack stand out in the follow view`)
}

test('climb, clip a cam, sit, stand, clean it, catch a fall and restart on a bare wall', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1536,
    900,
    async ({ state, key, seconds, shot, page }) => {
      const start = await state()
      await key('t')
      assert.match(await page.locator('#notice').textContent(), /clip/i)
      assert.equal((await state()).status, 'climbing')
      await key('g')
      await seconds(0.55)
      const draw = await state()
      assert.equal(draw.gear.length, 0)
      assert.equal(draw.limbs[1].cam, 0)
      await seconds(0.6)
      await shot(`${path}/cam-in-hand`)
      await page.mouse.click(480, 450, { button: 'right' })
      await seconds(1)
      assert.ok((await state()).limbs.every((c) => c.on && c.cam === null))
      await key('g')
      await seconds(0.28)
      const samples = [
        [0.5, 1.33],
        [0.53, 1.83],
      ]
      const dark = await page.evaluate(slotLight, samples)
      await seconds(1)
      checkGlow(dark, await page.evaluate(slotLight, samples))
      const aim = async (x, y) => {
        const [u, v] = await page.evaluate(([x, y]) => window.pitch.project(x, y), [x, y])
        await page.mouse.move(u, v, { steps: 10 })
        await seconds(0.36)
      }
      await aim(0.21, 1.56)
      const before = await state()
      assert.equal(before.gear.length, 0)
      checkGlow(dark, await page.evaluate(slotLight, samples))
      await shot(`${path}/cam-options`)
      await aim(0.39, 1.35)
      const ready = await state()
      assert.ok(ready.limbs[1].tip[0] > before.limbs[1].tip[0] + 0.09)
      await page.mouse.down()
      await page.mouse.up()
      await seconds(0.12)
      const placed = await state()
      assert.equal(placed.gear.length, 1)
      assert.ok(Math.abs(placed.gear[0].point[0] - 0.39) < 0.08)
      assert.equal(placed.limbs[1].cam, null)
      assert.ok(!placed.gear[0].clipped && placed.limbs.slice(0, 2).some((l) => !l.on))
      await seconds(0.78)
      await key('g')
      await seconds(0.85)
      const clipped = await state()
      assert.ok(clipped.gear[0].clipped)
      assert.ok(clipped.line.some((p) => p.every((v, i) => v === clipped.gear[0].clip[i])))
      await shot(`${path}/clipped`)
      await key('t')
      await seconds(1.55)
      const rest = await state()
      assert.equal(rest.status, 'resting')
      assert.ok(rest.tension > 300 && rest.hip[1] < start.hip[1] - 0.04)
      assert.deepEqual(
        rest.limbs.map((l) => l.on),
        [false, false, true, true],
      )
      assert.equal(rest.limbs.slice(0, 2).filter((l) => l.touching).length, 1)
      assert.ok(rest.limbs.slice(0, 2).every((l) => !l.load))
      await shot(`${path}/rest`)
      await key('b')
      assert.equal((await state()).gear.length, 1)
      await key('t')
      await seconds(1.15)
      const back = await state()
      assert.equal(back.status, 'climbing')
      assert.equal(back.moves + back.falls, 0)
      assert.deepEqual(
        back.limbs.map((l) => l.tip),
        start.limbs.map((l) => l.tip),
      )
      await key('b')
      await seconds(0.9)
      assert.equal((await state()).gear.length, 0)
      await key('g')
      await seconds(1)
      await key('g')
      await seconds(0.35)
      await key('g')
      await seconds(0.9)
      await key('x')
      await seconds(1.6)
      const caught = await state()
      assert.equal(caught.status, 'caught')
      assert.ok(start.hip[1] - caught.hip[1] < 0.55)
      await key('r')
      await seconds(0.8)
      const reset = await state()
      assert.equal(reset.gear.length, 0)
      assert.equal(reset.falls, 0)
      assert.ok(reset.limbs.every((l) => l.on))
    },
    wallURL('sunward'),
  )
})

test('pass the cam into the left hand, take the weight on the old hold and place the same piece', async () => {
  await browserRun(
    1440,
    900,
    async ({ page, key, seconds, state, shot }) => {
      const [start] = (await state()).limbs
      await page.keyboard.press('Space+d')
      await key('g')
      await seconds(1.15)
      const draw = await state()
      const slot = draw.limbs[1].cam
      assert.notEqual(slot, null)
      await page.keyboard.press('Space+w')
      await seconds(1)
      const passed = await state()
      assert.equal(passed.live, 0)
      assert.equal(passed.selected, 0)
      assert.equal(passed.limbs[0].cam, slot)
      assert.ok(passed.limbs[1].on && passed.limbs[1].cam === null)
      assert.deepEqual(passed.limbs[1].tip, start.tip)
      assert.equal(passed.moves + passed.gear.length, 0)
      const [x, y] = await page.evaluate(() => window.pitch.project(-0.267, 1.354))
      await page.mouse.move(x, y)
      await seconds(0.6)
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/cam-passed`)
      await page.mouse.click(x, y)
      await seconds(1.1)
      const placed = await state()
      assert.deepEqual(
        placed.gear.map((s) => s.slot),
        [slot],
      )
      assert.ok(placed.limbs.every((l) => l.on && l.cam === null))
      assert.equal(placed.moves + placed.falls, 0)
    },
    wallURL('rift'),
  )
})

test('the Split Pillar crack stands out as soon as the cam is up and accepts placement on the glow', async () => {
  await browserRun(
    1536,
    900,
    async ({ page, key, seconds, state, shot }) => {
      const slot = [0.47, 1.33]
      const samples = [slot, [0.88, 1.37]]
      await key('g')
      await seconds(0.22)
      const dark = await page.evaluate(slotLight, samples)
      await seconds(0.96)
      checkGlow(dark, await page.evaluate(slotLight, samples))
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/pillar-cam`)
      const [x, y] = await page.evaluate(([x, y]) => window.pitch.project(x, y), slot)
      await page.mouse.move(x, y)
      await seconds(0.44)
      await page.mouse.click(x, y)
      await seconds(0.22)
      const { gear } = await state()
      assert.equal(gear.length, 1)
      assert.ok(Math.hypot(gear[0].point[0] - slot[0], gear[0].point[1] - slot[1]) < 0.04)
    },
    wallURL('pillar'),
  )
})

test('the left-hand cam reveals a vertical slot behind the climber until it is placed', async () => {
  await browserRun(
    1536,
    900,
    async ({ page, key, seconds, state, shot }) => {
      const behind = [-0.29, 1.02]
      const samples = [behind, [0.56, 1.324]]
      await page.keyboard.down('Space')
      await key('w')
      await page.keyboard.up('Space')
      await key('g')
      await seconds(0.22)
      const dark = await page.evaluate(slotLight, samples)
      await seconds(0.96)
      const lit = await page.evaluate(slotLight, samples)
      const bright = (frame, i) => frame[i].filter((v, k) => v - dark[i][k] > 48).length
      assert.ok(bright(lit, 0) > 100, `only ${bright(lit, 0)} bright pixels through the jumper`)
      assert.ok(bright(lit, 1) < 50, 'the other hand’s opening should stay dark')
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/pillar-cam-behind`)
      const [x, y] = await page.evaluate(([x, y]) => window.pitch.project(x, y), behind)
      await page.mouse.move(x, y, { steps: 10 })
      await seconds(0.52)
      await page.mouse.click(x, y)
      await seconds(0.8)
      const { gear } = await state()
      assert.equal(gear.length, 1)
      assert.ok(Math.hypot(gear[0].point[0] - behind[0], gear[0].point[1] - behind[1]) < 0.04)
      assert.ok(bright(await page.evaluate(slotLight, samples), 0) < 50, 'clear the trace after placement')
    },
    wallURL('pillar'),
  )
})
