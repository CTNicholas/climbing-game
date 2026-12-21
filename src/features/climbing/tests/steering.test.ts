import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lower, upper } from '../anatomy'
import { Climb, step } from '../climb'
import { Belay } from '../../rope'
import { Steering } from '../steering'
import { rock, station } from '../../../../tests/granite'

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

test('a raised left hip gives the outboard shoe room above the jam but still limits the step', () => {
  const { game, input, run, limbs } = start()
  const anchors = limbs.map((c) => c.tip.clone()),
    leg = limbs[2]
  input.select(2)
  input.point(rock.contact(-0.33, 1.12, true))
  run(145)

  assert.ok(leg.tip.y > 0.98 && leg.tip.y < 1.02)
  assert.ok(leg.root.y > game.pose.pelvis.y + 0.014)
  const slope = (leg.root.y - limbs[3].root.y) / (leg.root.x - limbs[3].root.x)
  assert.ok(leg.end.y < leg.root.y + slope * (leg.end.x - leg.root.x))
  assert.ok(leg.bend.y > leg.end.y + 0.15)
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

test('with both hands left, a right foothold too high in close becomes reachable farther out', () => {
  const { game, input, run, limbs } = start()
  for (const [hand, x, y] of [
    [0, -0.53, 1.41],
    [1, -0.4, 1.395],
  ] as const) {
    input.select(hand)
    input.point(rock.contact(x, y, false))
    run(90)
    assert.ok(input.grip())
    run(120)
  }
  const anchors = limbs.slice(0, 3).map((limb) => limb.tip.clone())
  const leg = limbs[3]
  input.select(3)
  const near = rock.contact(0.06, 0.87, true)
  input.point(near)
  run(135)
  const low = leg.tip.y
  assert.equal(game.preview(3, near), 'out')
  assert.equal(input.grip(), false)
  input.point(rock.contact(0.31, 0.87, true))
  run(90)
  const middle = leg.tip.y
  assert.ok(middle > low + 0.035)
  const wide = rock.contact(0.56, 0.87, true)
  input.point(wide)
  run(120)
  assert.ok(leg.tip.y > middle + 0.02 && Math.abs(leg.tip.y - wide.point.y) < 0.003)
  assert.ok(!leg.contact && leg.root.y > limbs[2].root.y)
  assert.equal(game.preview(3, wide), 'good')
  assert.ok(input.grip())
  run(180)
  assert.ok(leg.contact && leg.tip.equals(wide.point))
  assert.ok(leg.bend.y > leg.end.y + 0.1)
  assert.ok(Math.abs(leg.root.distanceTo(leg.bend) - upper[3]) < 1e-6)
  assert.ok(Math.abs(leg.bend.distanceTo(leg.end) - lower[3]) < 1e-6)
  assert.ok(anchors.every((point, i) => limbs[i].contact && point.equals(limbs[i].tip)))
  assert.equal(game.moves, 3)
  assert.equal(game.falls, 0)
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
