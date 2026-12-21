import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

test('losing both hands gives a brief peripheral warning before the feet slip, without moving the camera', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1280,
    800,
    async ({ page, state, key, seconds, shot }) => {
      await key('c')
      await seconds(0.9)
      const reach = async (index, x, y) => {
        const limb = (await state()).limbs[index]
        const [u, v] = await page.evaluate(([x, y]) => window.pitch.project(x, y), [x, y])
        await page.mouse.move(limb.pixel[0], limb.pixel[1])
        await page.mouse.down()
        await page.mouse.move(u, v, { steps: 3 })
      }
      await reach(0, 0.198, 1.66)
      await seconds(0.14)
      await page.mouse.up()
      await seconds(0.6)
      const calm = await state()
      assert.ok(!calm.limbs[0].on && calm.limbs[0].touching)
      const peripheral = async () => {
        const gl = document.querySelector('canvas').getContext('webgl2')
        const pixels = new Uint8Array(100 * 100 * 4)
        await new Promise(requestAnimationFrame)
        gl.readPixels(30, 665, 100, 100, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let total = 0
        for (let i = 1; i < pixels.length; i += 4) total += pixels[i]
        return total / 10_000
      }
      const baseline = await page.evaluate(peripheral)
      await reach(1, 0.38, 1.53)
      await seconds(0.15)
      await page.mouse.up()
      await page.waitForFunction(() => window.pitch.read().panic > 0.65, undefined, { timeout: 5000 })
      const danger = await state()
      const dim = await page.evaluate(peripheral)
      await shot(`${path}/slipping`)
      assert.ok(!danger.falls && danger.limbs[3].strain > 0.5 && danger.breathRate > calm.breathRate + 4)
      assert.ok(dim < baseline * 0.9, `no peripheral change: ${baseline} → ${dim}`)
      assert.ok(Math.hypot(...danger.direction.map((v, i) => v - calm.direction[i])) < 0.015)
      await seconds(1.6)
      const caught = await state()
      assert.ok(caught.status === 'caught' && caught.panic < 0.01)
    },
    process.env.PITCH_URL,
  )
})
