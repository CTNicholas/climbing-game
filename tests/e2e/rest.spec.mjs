import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun, wallURL } from '../../tools/views.mjs'

test('Rest and E settle the same stance on the wall and give control back on the next reach', async () => {
  await browserRun(
    1280,
    800,
    async ({ page, state, key, seconds }) => {
      const button = page.getByRole('button', { name: 'Rest', exact: true })
      const active = page.getByRole('button', { name: 'Climb', exact: true })
      assert.ok(await button.isVisible())
      const before = await state()
      await button.click()
      await seconds(0.85)
      const settled = await state()
      assert.ok(await active.isVisible())
      assert.ok(settled.relaxing && settled.status === 'climbing' && !settled.falls && !settled.moves)
      assert.ok(settled.hip[2] < before.hip[2] - 0.025)
      assert.deepEqual(
        settled.limbs.map((l) => l.tip),
        before.limbs.map((l) => l.tip),
      )
      await key('e')
      assert.equal((await state()).relaxing, false)
      await page.keyboard.down('w')
      await seconds(0.35)
      assert.notEqual((await state()).live, null)
      await key('e')
      await seconds(0.8)
      await page.keyboard.up('w')
      const back = await state()
      assert.ok(back.relaxing && back.live === null && !back.moves)
      assert.deepEqual(
        back.limbs.map((l) => l.tip),
        before.limbs.map((l) => l.tip),
      )
      await page.keyboard.down('a')
      await seconds(0.2)
      await page.keyboard.up('a')
      const moving = await state()
      assert.ok(!moving.relaxing && moving.live !== null)
      await key('r')
      await key('g')
      await seconds(0.9)
      assert.ok(!(await button.isVisible()))
      const carried = (await state()).limbs.map((limb) => limb.cam)
      assert.ok(carried.includes(0))
      await key('e')
      await seconds(0.12)
      assert.deepEqual(
        (await state()).limbs.map((limb) => limb.cam),
        carried,
      )
      assert.equal((await state()).relaxing, false)
      await key('r')
      await key('p')
      const { eye } = await state()
      await page.keyboard.down('e')
      await page.waitForFunction((y) => window.pitch.read().eye[1] > y + 0.05, eye[1])
      await page.keyboard.up('e')
      assert.ok(!(await button.isVisible()) && !(await state()).relaxing)
      await key('p')
      await key('x')
      await seconds(0.2)
      await key('e')
      assert.ok(!(await button.isVisible()) && !(await state()).relaxing)
    },
    wallURL('rift'),
  )
})

test('only the developer menu shows fatigue, tracking the most tired limb through effort and recovery', async () => {
  await browserRun(
    1280,
    800,
    async ({ page, state, key, seconds, shot }) => {
      const bar = page.getByRole('meter', { name: 'Fatigue' })
      assert.equal(await bar.isVisible(), false)
      await key('F2')
      assert.ok(await bar.isVisible())
      const reading = () =>
        bar.evaluate((meter) => {
          const limbs = window.pitch.read().limbs
          return [meter.value / meter.max, Math.max(...limbs.map((limb) => limb.fatigue))]
        })
      assert.deepEqual(await reading(), [0, 0])
      await key('F2')
      const [x, y] = (await state()).limbs[3].pixel
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + 30, y - 50, { steps: 4 })
      await seconds(2.4)
      assert.equal(await bar.isVisible(), false)
      await key('F2')
      await seconds(0.1)
      const [level, peak] = await reading()
      assert.ok(level > 0.02 && Math.abs(level - peak) <= 0.0051, `${level} shown for ${peak} fatigue`)
      await key('e')
      await page.mouse.up()
      await seconds(0.35)
      await shot(`${process.env.EVIDENCE ?? '.work/e2e'}/wall-rest`)
      await seconds(1.8)
      const [rested, actual] = await reading()
      assert.ok(rested < level && Math.abs(rested - actual) <= 0.0051)
      await key('F2')
      await key('r')
      await page.setViewportSize({ width: 390, height: 700 })
      await seconds(0.1)
      assert.equal(await bar.isVisible(), false)
      await page.getByRole('button', { name: 'Rest', exact: true }).click()
      await seconds(0.2)
      assert.ok((await state()).relaxing)
      await key('F2')
      await seconds(0.1)
      assert.deepEqual(await reading(), [0, 0])
    },
    wallURL('rift'),
  )
})
