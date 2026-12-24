import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun, wallURL } from '../../tools/views.mjs'

test('a click placement, right click and Left Shift lift the same hand and restore its previous grip', async () => {
  await browserRun(
    1280,
    800,
    async ({ page, state, seconds, key }) => {
      await key('c')
      await seconds(0.8)
      const start = (await state()).limbs[1].tip
      const project = (p) => page.evaluate(([x, y]) => window.pitch.project(x, y).slice(0, 2), p)
      const goal = await project([0.335, 1.338])
      await page.mouse.click(...(await project(start)))
      await page.mouse.move(...goal, { steps: 8 })
      await page.mouse.click(...goal)
      await seconds(0.83)
      const planted = await state()
      assert.ok(planted.moves === 1 && planted.live !== null && planted.live !== 1)
      const [x, y, z] = planted.limbs[1].tip
      assert.ok(Math.hypot(x - 0.335, y - 1.338) < 0.01)
      await page.mouse.click(...goal, { button: 'right' })
      await seconds(0.45)
      const { limbs, live } = await state()
      assert.equal(live, 1)
      const hand = limbs[1]
      assert.ok(!hand.on && !hand.touching && !hand.load && limbs[planted.live].on)
      assert.ok(Math.hypot(hand.tip[0] - x, hand.tip[1] - y, hand.tip[2] - z - 0.026) < 0.002)
      await page.keyboard.press('ShiftLeft')
      await seconds(0.85)
      const restored = await state()
      assert.ok(restored.live === null && restored.moves === 0 && restored.limbs.every((limb) => limb.on))
      assert.deepEqual(restored.limbs[1].tip, start)
    },
    wallURL('rift'),
  )
})

async function limbLight(onEntry = false) {
  if (onEntry) {
    document.querySelector('canvas').addEventListener(
      'pointermove',
      () => {
        window.firstReveal = limbLight()
      },
      { once: true },
    )
    return
  }
  await new Promise(requestAnimationFrame)
  const gl = document.querySelector('canvas').getContext('webgl2')
  return window.pitch.read().limbs.map(({ pixel: [x, y] }) => {
    const pixels = new Uint8Array(56 * 56 * 4)
    gl.readPixels(
      Math.round(x) - 28,
      innerHeight - Math.round(y) - 28,
      56,
      56,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixels,
    )
    return Array.from(pixels.filter((_, i) => i % 4 === 1))
  })
}

async function idleLight(page, seconds) {
  const frames = [await page.evaluate(limbLight)]
  for (let n = 0; n < 14; n++) {
    await seconds(0.12)
    frames.push(await page.evaluate(limbLight))
  }
  const range = (pick) => frames[0].map((limb, i) => limb.map((_, k) => pick(...frames.map((f) => f[i][k]))))
  return { bright: range(Math.max), dark: range(Math.min) }
}

async function reveal(page, seconds, x, y) {
  const { bright: off } = await idleLight(page, seconds)
  await page.evaluate(() => {
    const gl = document.querySelector('canvas').getContext('webgl2')
    window.hoverWork = []
    for (const name of ['compileShader', 'getProgramInfoLog']) {
      const original = gl[name]
      gl[name] = (arg) => {
        window.hoverWork.push(name)
        return original.call(gl, arg)
      }
    }
  })
  await page.evaluate(limbLight, true)
  await page.mouse.move(x, y)
  const first = await page.evaluate(() => window.firstReveal)
  await seconds(0.23)
  const on = await page.evaluate(limbLight)
  assert.deepEqual(await page.evaluate(() => window.hoverWork), [], 'no shader setup during first reveal')
  const brighter = (i, rise = 18, frame = on, baseline = off) =>
    frame[i].filter((light, k) => light - baseline[i][k] > rise).length
  return { first, brighter }
}

test('hovering over the climber traces only the hidden hand and it can be dragged through the jumper', async () => {
  await browserRun(
    1280,
    800,
    async ({ page, state, key, seconds, shot }) => {
      const start = await state()
      await page.mouse.move(...start.limbs[2].pixel)
      await seconds(0.15)
      assert.equal((await state()).calls, start.calls, 'no extra draws with hands and shoes exposed')
      await key('c')
      await seconds(0.9)
      const {
        pixel: [x, y],
        tip,
      } = (await state()).limbs[0]
      const project = (p) => page.evaluate(([x, y]) => window.pitch.project(x, y), p)
      const [sx, sy] = await project(tip)
      const [u, v] = await project([0.061, 1.105])
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + u - sx, y + v - sy, { steps: 5 })
      await seconds(0.6)
      await page.mouse.up()
      await page.mouse.move(80, 120)
      await seconds(1.2)
      const tucked = await state()
      const landed = tucked.limbs[0]
      const [lx, ly] = await project(landed.tip)
      const [wx, wy] = await project([0.061, 1.105])
      const exact = Math.abs(landed.tip[0] - 0.061) < 0.005
      const caught = landed.purchase >= 0.44 && Math.hypot(lx - wx, ly - wy) < 31
      assert.ok(landed.touching && (exact || caught), JSON.stringify([landed.tip, landed.purchase]))
      const [hx, hy] = tucked.limbs[0].pixel
      const { brighter, first } = await reveal(page, seconds, hx + 8, hy + 60)
      assert.equal((await state()).calls, tucked.calls + 2, 'trace only the tucked hand')
      const hidden = brighter(0)
      const visible = brighter(1)
      assert.ok(hidden > 45 && hidden < 500 && visible < 25, JSON.stringify({ hidden, visible }))
      assert.ok(brighter(0, 50) > 15, 'a distinct warm rim over dark wool')
      assert.ok(brighter(0, 18, first) < hidden * 0.35, 'the outline should fade in, not pop in on entry')
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/hidden-hand`)
      await page.mouse.move(80, 120)
      await seconds(0.12)
      assert.equal((await state()).calls, tucked.calls, 'stop tracing on exit')
      assert.ok(brighter(0, 18, undefined, await page.evaluate(limbLight)) > 45)
      await key('F2')
      await page.getByRole('combobox', { name: 'Top' }).selectOption('oat')
      await key('Escape')
      await seconds(0.18)
      const pale = await idleLight(page, seconds)
      await page.mouse.move(hx, hy)
      await page.locator('canvas[data-limb]').waitFor({ timeout: 1500 })
      await seconds(0.23)
      const highlighted = await page.evaluate(limbLight)
      const contrast = (i) =>
        highlighted[i].filter((value, k) => value > pale.bright[i][k] + 15 || value < pale.dark[i][k] - 15)
          .length
      assert.ok(
        contrast(0) > 90 && contrast(1) < 25,
        `pale wool: ${contrast(0)} hidden, ${contrast(1)} exposed`,
      )
      const [tx, ty] = await project(tip)
      const [ax, ay] = await project(tucked.limbs[0].tip)
      assert.ok(Math.hypot(hx - ax, hy - ay) > 5)
      await page.mouse.down()
      await page.mouse.move(hx + 5, hy - 2)
      const [mx, my] = await project((await state()).limbs[0].aim)
      assert.ok(Math.hypot(mx - ax - 5, my - ay + 2) < 1, 'no jump on picking up a hidden hand')
      await page.mouse.move(hx + tx - ax, hy + ty - ay, { steps: 5 })
      assert.equal((await state()).live, 0)
      await page.mouse.up()
      await seconds(0.9)
      const restored = await state()
      assert.equal(restored.live, null)
      assert.ok(restored.limbs[0].on && Math.abs(restored.limbs[0].tip[1] - tip[1]) < 0.005)
      assert.deepEqual(restored.limbs[1].tip, tucked.limbs[1].tip)
    },
    process.env.PITCH_URL,
  )
})

test('a shoe behind the climber fades into view and can be picked up without lighting the exposed shoe', async () => {
  await browserRun(
    1280,
    800,
    async ({ page, state, drag, seconds, shot }) => {
      await drag(470, 220, 210, 110)
      await page.mouse.move(20, 65)
      await seconds(0.8)
      const tucked = await state()
      const [x, y] = tucked.limbs[3].pixel
      const { brighter, first } = await reveal(page, seconds, x, y)
      const hidden = brighter(3)
      const visible = brighter(2)
      assert.ok(hidden > 110 && hidden < 500 && visible < 25, JSON.stringify({ hidden, visible }))
      assert.ok(brighter(3, 45) > 48, 'the shoe rim stays visible across the harness')
      assert.ok(brighter(3, 18, first) < hidden * 0.35, 'the shoe outline fades in')
      assert.equal((await state()).calls, tucked.calls + 2, 'trace only the covered shoe')
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/hidden-shoe`)
      await page.mouse.down()
      await page.mouse.move(x + 6, y)
      await seconds(0.05)
      const dragging = await state()
      assert.equal(dragging.live, 3)
      assert.equal(dragging.calls, tucked.calls)
      await page.mouse.up()
    },
    process.env.PITCH_URL,
  )
})
