import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun, wallURL } from '../../tools/views.mjs'

async function reach(page, state, index, x, y) {
  const limb = (await state()).limbs[index]
  const project = (p) => page.evaluate(([x, y]) => window.pitch.project(x, y), p)
  const [u, v] = await project([x, y])
  const [fromX, fromY] = await project(limb.tip)
  await page.mouse.move(fromX, fromY)
  await page.mouse.down()
  await page.mouse.move(u, v, { steps: 3 })
}

test('a placement lights one, two or three bars, including a single bar for a flat palm or a smeared shoe', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1280,
    800,
    async ({ page, state, key, seconds, shot }) => {
      const marks = page.getByRole('img', { name: /hold/i })
      for (const [i, x, y, quality, count] of [
        [1, 0.28, 1.29, 'poor', 1],
        [0, 0.198, 1.66, 'poor', 1],
        [3, 0.35, 0.4, 'poor', 1],
        [1, 0.47, 1.44, 'medium', 2],
        [0, 0.48, 1.54, 'medium', 2],
        [1, 0.56, 1.323, 'good', 3],
        [0, -0.222, 1.525, 'good', 3],
        [2, -0.4, 0.47, 'good', 3],
      ]) {
        await key('r')
        await key('c')
        await seconds(0.9)
        await reach(page, state, i, x, y)
        await seconds(0.21)
        assert.equal(await marks.isVisible(), false)
        await page.mouse.up()
        await page.waitForFunction(() => window.pitch.read().moves === 1, undefined, { timeout: 3000 })
        await seconds(0.16)
        assert.ok((await state()).limbs[i].on, `limb ${i} failed to plant on ${x}, ${y}`)
        assert.equal(await marks.getAttribute('aria-label'), `${quality} hold`, `limb ${i} at ${x}, ${y}`)
        assert.ok(await marks.isVisible())
        const cue = await marks.evaluate((el, i) => {
          const [x, y] = window.pitch.project(...window.pitch.read().limbs[i].tip)
          const box = el.getBoundingClientRect()
          const bars = [...el.children].map((bar) => getComputedStyle(bar))
          return {
            colour: bars[0].backgroundColor.match(/\d+/g).map(Number),
            lit: bars.filter((bar) => bar.backgroundColor !== 'rgba(0, 0, 0, 0)' && Number(bar.opacity) > 0.7)
              .length,
            hollow: bars.filter(
              (bar) =>
                bar.backgroundColor === 'rgba(0, 0, 0, 0)' &&
                parseFloat(bar.borderWidth) > 0 &&
                Number(bar.opacity) > 0.7,
            ).length,
            distance: Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y),
            opacity: Number(getComputedStyle(el).opacity),
          }
        }, i)
        assert.equal(cue.lit, count)
        assert.equal(cue.hollow, 3 - count)
        if (quality === 'medium') {
          const [red, green, blue] = cue.colour
          assert.ok(red >= 235 && green >= 215 && blue < 120, `expected yellow, got ${cue.colour}`)
        }
        assert.ok(cue.distance > 18 && cue.distance < 58 && cue.opacity > 0.8, JSON.stringify(cue))
        await shot(`${path}/hold-${quality}`)
        await seconds(0.85)
        assert.equal(await marks.isVisible(), false)
      }
    },
    wallURL('sunward'),
  )
})

test('one release at the edge of reach plants a weak grip and frees the pointer', async () => {
  await browserRun(
    1280,
    800,
    async ({ page, state, key, seconds }) => {
      await key('c')
      await seconds(0.9)
      await reach(page, state, 1, 0.82, 1.439)
      await page.mouse.up()
      assert.equal((await state()).live, null)
      await page.waitForFunction(() => window.pitch.read().moves === 1, undefined, { timeout: 3000 })
      await seconds(0.16)
      const { limbs, moves } = await state()
      const hand = limbs[1]
      assert.ok(!hand.moving && hand.touching && hand.on && hand.load > 0)
      assert.ok(Math.hypot(hand.tip[0] - 0.82, hand.tip[1] - 1.439) < 0.15)
      assert.equal(moves, 1)
      assert.ok(await page.getByRole('img', { name: 'poor hold' }).isVisible())
      await page.mouse.move(100, 720)
      await seconds(0.5)
      const settled = await state()
      assert.equal(settled.live, null)
      assert.ok(settled.limbs[1].touching)
      assert.deepEqual(settled.limbs[1].tip, hand.tip)
    },
    wallURL('sunward'),
  )
})

test('the peripheral warning leaves time to regrip, then an unanswered slip ends on the rope without camera shake', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1280,
    800,
    async ({ page, state, key, seconds, shot }) => {
      await key('c')
      await seconds(0.9)
      await reach(page, state, 0, 0.198, 1.66)
      await seconds(0.21)
      await page.mouse.up()
      await seconds(0.6)
      const calm = await state()
      assert.ok(calm.limbs[0].on && calm.limbs[0].touching && calm.limbs[0].grip === 'smear')
      assert.ok(await page.getByRole('img', { name: 'poor hold' }).isVisible())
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
      const leaveLedge = async () => {
        await reach(page, state, 1, 0.38, 1.53)
        await seconds(0.15)
        await page.mouse.up()
      }
      await leaveLedge()
      await page.waitForFunction(() => window.pitch.read().panic > 0.15, undefined, { timeout: 5000 })
      await seconds(1.05)
      const slipping = await state()
      assert.ok(
        slipping.panic > 0.4 && !slipping.falls && slipping.limbs[1].on && slipping.limbs[1].grip === 'smear',
      )
      const [x, y] = calm.limbs[1].tip
      await reach(page, state, 1, x, y)
      await seconds(0.16)
      await page.mouse.up()
      await seconds(1.2)
      const saved = await state()
      assert.ok(saved.limbs[1].on && saved.limbs[1].load > 0 && !saved.falls && saved.panic < 0.01)
      await leaveLedge()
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
    wallURL('sunward'),
  )
})
