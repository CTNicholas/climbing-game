import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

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
      await seconds(0.16)
      const placed = await state()
      assert.equal(placed.gear.length, 1)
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
    process.env.PITCH_URL,
  )
})
