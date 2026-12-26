import assert from 'node:assert/strict'
import test from 'node:test'
import { allPitches, stationFor } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { Climb } from '../climb'

test('each of the six starts puts both climbers on separate, solid holds at the requested height', () => {
  for (const load of allPitches) {
    const wall = load()
    const rope = new Belay(wall.height, stationFor(wall))
    const game = new Climb(wall, rope)
    for (const level of ['upper', 'middle', 'lower'] as const) {
      const height = { lower: 0.8, middle: 2.12, upper: 3.12 }[level]
      for (const side of ['left', 'right'] as const) {
        for (const guest of [false, true]) {
          const at = `${wall.face} ${level} ${side}, guest: ${guest}`
          game.reset(guest, `${level}-${side}`)
          assert.equal(game.time, 0)
          assert.equal(game.status, 'climbing')
          assert.equal(game.moving, null)
          assert.equal(game.summit, null, at)
          const anchor = rope.line().at(-1)!
          assert.ok(anchor.y < Math.min(...game.pose.limbs.map((c) => c.tip.y)), at)
          assert.ok(
            rope.line().every((v) => v.y <= game.pose.tie.y),
            at,
          )
          const points = game.pose.limbs.map((limb) => limb.tip.clone())
          for (let tick = 0; tick < 480; tick++) game.tick()
          assert.equal(game.status, 'climbing', at)
          assert.equal(game.moves + game.falls, 0, at)
          assert.ok(Math.abs(game.pose.pelvis.y - height) < 0.34, at)
          assert.ok((side === 'left') !== guest ? game.pose.pelvis.x < -0.75 : game.pose.pelvis.x > -0.2, at)
          assert.ok(game.pose.panic < 0.05 && rope.tension < 55, at)
          assert.ok(rope.line().at(-1)!.equals(stationFor(wall)), at)
          for (const [i, limb] of game.pose.limbs.entries()) {
            assert.ok(limb.contact && limb.tip.distanceTo(points[i]) < 0.001, `${at}, limb ${i}`)
            assert.ok(Math.abs(limb.tip.z - wall.height(limb.tip.x, limb.tip.y)) < 0.0001)
            assert.ok(limb.bend.z > wall.height(limb.bend.x, limb.bend.y) + 0.05, `${at}, joint ${i}`)
          }
          game.lift(0)
        }
      }
    }
  }
})
