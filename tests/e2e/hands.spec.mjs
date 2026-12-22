import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

async function handLight(onEntry = false) {
  if (onEntry) {
    document.querySelector('canvas').addEventListener(
      'pointermove',
      () => {
        window.firstReveal = handLight()
      },
      { once: true },
    )
    return
  }
  await new Promise(requestAnimationFrame)
  const gl = document.querySelector('canvas').getContext('webgl2')
  return window.pitch
    .read()
    .limbs.slice(0, 2)
    .map(({ pixel: [x, y] }) => {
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

test('hovering over the climber traces only the hidden hand and it can be dragged through the jumper', async () => {
  await browserRun(
    1280,
    800,
    async ({ page, state, key, seconds, shot }) => {
      const start = await state()
      await page.mouse.move(...start.limbs[2].pixel)
      await seconds(0.15)
      assert.equal((await state()).calls, start.calls, 'no extra draws with both hands exposed')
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
      assert.ok(tucked.limbs[0].touching && Math.abs(tucked.limbs[0].tip[0] - 0.061) < 0.005)
      const off = await page.evaluate(handLight)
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
      const [hx, hy] = tucked.limbs[0].pixel
      await page.evaluate(handLight, true)
      await page.mouse.move(hx + 8, hy + 60)
      const first = await page.evaluate(() => window.firstReveal)
      await seconds(0.23)
      const on = await page.evaluate(handLight)
      assert.deepEqual(await page.evaluate(() => window.hoverWork), [], 'no shader setup during first reveal')
      assert.equal((await state()).calls, tucked.calls + 2, 'trace only the tucked hand')
      const brighter = (i, baseline, frame = on) =>
        frame[i].filter((light, k) => light - baseline[i][k] > 18).length
      const hidden = brighter(0, off)
      const visible = brighter(1, off)
      assert.ok(hidden > 45 && hidden < 500 && visible < 25, JSON.stringify({ hidden, visible }))
      assert.ok(brighter(0, off, first) < hidden * 0.35, 'the outline should fade in, not pop in on entry')
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/hidden-hand`)
      await page.mouse.move(80, 120)
      await seconds(0.12)
      assert.equal((await state()).calls, tucked.calls, 'stop tracing on exit')
      assert.ok(brighter(0, await page.evaluate(handLight)) > 45)
      await key('F2')
      await page.getByRole('combobox', { name: 'Top' }).selectOption('oat')
      await key('Escape')
      await seconds(0.18)
      const pale = await page.evaluate(handLight)
      await page.mouse.move(hx, hy)
      await page.locator('canvas[data-limb]').waitFor({ timeout: 1500 })
      await seconds(0.23)
      const highlighted = await page.evaluate(handLight)
      const contrast = (i) => highlighted[i].filter((value, k) => Math.abs(value - pale[i][k]) > 15).length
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
