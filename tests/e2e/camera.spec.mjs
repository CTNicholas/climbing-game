import assert from 'node:assert/strict'
import test from 'node:test'
import { browserRun } from '../../tools/views.mjs'

const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]))

test('turn and recenter without dropping, fly around a stationary climber and return to the same shot', async () => {
  const path = process.env.EVIDENCE ?? '.work/e2e'
  await browserRun(
    1440,
    900,
    async ({ page, key, state, seconds, drag, shot }) => {
      await seconds(0.75)
      const home = await state()
      await drag(160, 230, 230, -60, 'middle')
      await page.mouse.wheel(0, 380)
      await seconds(0.45)
      assert.ok(distance(home.eye, (await state()).eye) < 0.003)
      await drag(150, 230, 235, 22)
      await seconds(0.6)
      const turned = await state()
      assert.ok(turned.eye[0] < turned.hip[0] - 0.5)
      assert.equal(turned.moves + turned.falls, 0)
      await shot(`${path}/turned`)
      await key('c')
      await seconds(0.7)
      assert.ok(distance(home.eye, (await state()).eye) < 0.005)
      await key('h')
      await page.getByRole('button', { name: 'Free camera' }).click()
      const frozen = await state()
      assert.ok(frozen.free && !frozen.paused)
      await drag(215, 432, 630, 0, 'left')
      await page.keyboard.down('w')
      await page.keyboard.down('e')
      await page.waitForFunction((y) => window.pitch.read().eye[1] > y + 0.35, frozen.eye[1])
      await page.keyboard.up('w')
      await page.keyboard.up('e')
      await key('x')
      await key('g')
      const valley = await state()
      assert.ok(valley.direction[2] > 0.7)
      assert.equal(valley.time, frozen.time)
      assert.deepEqual(valley.hip, frozen.hip)
      assert.equal(valley.gear.length, 0)
      await shot(`${path}/valley`)
      await key('Escape')
      await seconds(0.3)
      const back = await state()
      assert.ok(!back.free && !back.paused && distance(home.eye, back.eye) < 0.005)
      assert.ok(back.limbs.every((limb) => limb.on && !limb.moving))
      await key('p')
      assert.equal((await state()).free, true)
      await key('p')
      assert.equal((await state()).free, false)
      await shot(`${path}/climb`)
      await key('v')
      await seconds(0.25)
      const eye = await state()
      await key('p')
      await page.waitForFunction((point) => window.pitch.read().eye[2] > point[2] + 1, eye.eye)
      await shot(`${path}/free-from-eye`)
      await key('p')
      await seconds(0.2)
      const returned = await state()
      assert.ok(returned.first && distance(returned.direction, eye.direction) < 0.001)
    },
    process.env.PITCH_URL,
  )
})
