import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Climb, step } from '../src/climb'
import { Belay } from '../src/features/rope'
import { Steering } from '../src/steering'
import { rock, station } from './granite'

function start() {
  const game = new Climb(rock, new Belay(rock.height, station))
  const input = new Steering(game)
  function run(ticks: number, x = 0, y = 0) {
    for (let n = 0; n < ticks; n++) {
      input.drive(x, y, step)
      game.tick()
    }
  }
  run(100)
  return { game, input, run, limbs: game.pose.limbs }
}

test('steering moves the actual limb before gripping, pauses, reverses and returns to the low step', () => {
  const { game, input, run, limbs } = start()
  assert.equal(input.selected, 2)
  const positions = limbs.map((c) => c.tip.clone())
  run(30, 0, 1)
  assert.equal(input.live, 2)
  assert.equal(game.moves, 0)
  assert.equal(limbs[2].contact, false)
  assert.ok(limbs[2].tip.y > positions[2].y + 0.12)
  run(14)
  const at = limbs[2].tip.clone()
  run(18)
  assert.ok(limbs[2].tip.distanceTo(at) < 0.001)
  run(19, 0, -1)
  assert.ok(limbs[2].tip.y < at.y - 0.04)
  input.cancel()
  run(110)
  assert.equal(game.moving, null)
  assert.equal(game.moves, 0)
  for (const [i, limb] of limbs.entries()) {
    assert.ok(limb.contact && limb.tip.distanceTo(positions[i]) < 0.0001)
  }
})

test('selection and a distant click cannot launch a limb; grip and undo resolve through contact', () => {
  const { game, input, run, limbs } = start()
  const from = limbs[2].tip.clone(),
    to = rock.contact(-0.4, 0.47, true)
  input.select(2)
  run(30)
  assert.equal(input.grip(), false)
  assert.ok(limbs[2].contact && limbs[2].tip.equals(from))
  input.point(to)
  assert.equal(input.grip(), false)
  run(46)
  const hovering = limbs[2].tip.clone()
  assert.ok(hovering.distanceTo(to.point) < 0.04 && hovering.z > to.point.z)
  assert.ok(!limbs[2].contact && game.moves === 0)
  assert.ok(input.grip())
  run(80)
  assert.equal(game.moves, 1)
  assert.ok(limbs[2].contact && limbs[2].tip.equals(to.point))
  assert.notEqual(input.selected, 2)
  input.cancel(true)
  run(110)
  assert.equal(game.moves, 0)
  assert.ok(limbs[2].contact && limbs[2].tip.equals(from))
})

test('shake-out unloads the tired hand, recovers and replaces it without scoring', () => {
  const { game, limbs, run } = start()
  const old = limbs[1].tip.clone()
  limbs[1].fatigue = 0.5
  game.shakeOut()
  run(70)
  assert.ok(!limbs[1].contact && limbs[1].load === 0 && limbs[1].fatigue < 0.45)
  assert.equal(limbs[0].contact, true)
  run(150)
  assert.ok(limbs[1].contact && limbs[1].tip.equals(old))
  assert.equal(game.moves, 0)
  assert.equal(game.falls, 0)
})

test('a manual hand can be steered and interrupted without lifting a second limb', () => {
  const { game, input, run, limbs } = start()
  const from = limbs[0].tip.clone()
  input.select(0)
  run(24, -1, 0)
  assert.ok(limbs[0].tip.x < from.x - 0.065)
  assert.equal(input.live, 0)
  input.select(3)
  run(4, 0, 1)
  assert.equal(limbs[3].contact, true)
  input.reset()
  game.reset()
  run(120)
  assert.ok(limbs.every((l) => l.contact))
  assert.equal(input.manual, null)
  assert.equal(game.moving, null)
  assert.equal(game.moves, 0)
})

test('a small hip rise lets the left shoe use the next jam but no higher shelf', () => {
  const { game, input, run, limbs } = start()
  const anchors = limbs.map((c) => c.tip.clone()),
    leg = limbs[2]
  input.select(2)
  input.point(rock.contact(-0.33, 0.98, true))
  run(145)
  // The original limit here was .898 m. Keep the gain to a few centimetres.
  assert.ok(leg.tip.y > 0.92 && leg.tip.y < 0.945)
  assert.ok(leg.root.y > game.pose.pelvis.y + 0.014)
  assert.ok(leg.end.y < leg.root.y && leg.bend.y > leg.end.y + 0.15)
  assert.equal(input.grip(), false)
  const jam = rock.contact(-0.33, 0.92, true)
  input.point(jam)
  run(65)
  assert.equal(game.preview(2, jam), 'good')
  assert.ok(input.grip())
  run(160)
  assert.ok(leg.contact && leg.tip.equals(jam.point))
  for (const i of [0, 1, 3]) assert.ok(limbs[i].contact && limbs[i].tip.equals(anchors[i]))
})

test('an impossibly high step stops at the hip, stays steerable, then takes a lower foothold', () => {
  const { game, input, run, limbs } = start()
  input.select(0)
  input.point(rock.contact(-0.222, 1.525, false))
  run(75)
  assert.ok(input.grip())
  run(120)
  const high = rock.contact(-0.19, 1.13, true),
    leg = limbs[2]
  input.select(2)
  input.point(high)
  run(90)
  assert.equal(game.preview(2, high), 'out')
  assert.ok(leg.end.y < leg.root.y && leg.bend.y > leg.end.y + 0.1)
  assert.ok(leg.bend.distanceTo(limbs[0].bend) > 0.125)
  assert.equal(input.grip(), false)
  assert.equal(input.live, 2)
  input.point(rock.contact(-0.26, 0.62, true))
  run(80)
  assert.ok(input.grip())
  run(120)
  assert.ok(leg.contact && leg.tip.y === 0.62)
  assert.equal(game.moves, 2)
})
