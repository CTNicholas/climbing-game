import assert from 'node:assert/strict'
import test from 'node:test'
import { Line3, Vector3 } from 'three'
import { copperRift, glass, seam } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { Climb } from '../climb'
import type { Start } from '../starts'
import { Steering } from '../steering'

const rift = copperRift()

function aimAtShoe(wall: typeof rift, start: Start, foot: 2 | 3) {
  const game = new Climb(wall, new Belay(wall.height))
  game.reset(false, start)
  const input = new Steering(game)
  const incoming = game.pose.limbs[foot]
  const other = foot === 2 ? 3 : 2
  const standing = game.pose.limbs[other]
  const hold = standing.tip.clone()
  const from = incoming.tip.clone()
  const hands = game.pose.limbs.slice(0, 2).map((c) => c.tip.clone())
  const run = (ticks: number) => {
    for (let k = 0; k < ticks; k++) game.tick()
  }
  run(120)
  input.select(foot)
  for (let k = 1; k <= 60; k++) {
    const at = from.clone().lerp(hold, k / 60)
    input.point(wall.contact(at.x, at.y, true))
    game.tick()
  }
  run(50)
  assert.ok(standing.contact && standing.tip.equals(hold))
  assert.ok(!incoming.contact && game.moves === 0)
  const land = (share: boolean) => {
    const previous = game.pose.limbs.map((c) => c.tip.clone())
    const line = new Line3(standing.tip, standing.end)
    const point = new Vector3()
    const closest = new Vector3()
    for (let k = 0; k < 180; k++) {
      game.tick()
      if (share) assert.ok(standing.contact && standing.tip.equals(hold))
      if (incoming.contact && !share) assert.ok(!standing.contact)
      for (const i of [2, 3]) {
        const tip = game.pose.limbs[i].tip
        assert.ok(tip.distanceTo(previous[i]) < 0.032, `shoe ${i} jumped on tick ${k}`)
        previous[i].copy(tip)
      }
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        point.lerpVectors(incoming.tip, incoming.end, t)
        const gap = line.closestPointToPoint(point, true, closest).distanceTo(point)
        assert.ok(gap > 0.075, `${wall.face} shoes only ${gap} m apart on tick ${k}`)
      }
      assert.ok(hands.every((p, i) => game.pose.limbs[i].contact && game.pose.limbs[i].tip.equals(p)))
    }
    assert.equal(game.falls, 0)
    assert.equal(game.moves, 1)
    assert.equal(game.moving, null)
    assert.ok(incoming.contact)
    assert.equal(standing.contact, share)
  }
  return { game, input, incoming, standing, from, hold, other, run, land }
}

test('aiming at the planted toe on a ledge seats both shoes and leaves the supporting foot alone', () => {
  for (const start of ['lower-right', 'middle-left', 'middle-right'] as const) {
    for (const i of [2, 3] as const) {
      const { input, hold, incoming, land } = aimAtShoe(rift, start, i)
      assert.ok(input.grip(i === 2), `${start} foot ${i}`)
      land(true)
      const gap = incoming.tip.distanceTo(hold)
      assert.ok(gap >= 0.115 && gap < 0.21, `matched ${gap} m from the other toe`)
      assert.ok(Math.abs(incoming.tip.y - hold.y) <= 0.065)
      assert.ok(rift.contact(incoming.tip.x, incoming.tip.y, true).purchase >= 0.54)
    }
  }
})

test('both knees and shoes turn towards an offset match instead of splaying to opposite sides', () => {
  for (const foot of [2, 3] as const) {
    const { game, input, hold, run } = aimAtShoe(rift, 'middle-left', foot)
    const { pelvis, limbs, pelvisQ } = game.pose
    const [, , left, right] = limbs
    const direction = Math.sign(hold.x - pelvis.x)
    assert.ok(input.grip(true))
    const knees = [left.bend.clone(), right.bend.clone()]
    const hips = pelvisQ.clone()
    for (let k = 0; k < 210; k++) {
      run(1)
      for (const i of [2, 3]) {
        const leg = limbs[i]
        assert.ok(knees[i - 2].distanceTo(leg.bend) < 0.05, `knee ${i} jumped at ${k}`)
        assert.ok(leg.bend.z > rift.height(leg.bend.x, leg.bend.y) + 0.06)
        knees[i - 2].copy(leg.bend)
      }
      assert.ok(left.bend.distanceTo(right.bend) > 0.135, `knees touched at ${k}`)
      assert.ok(hips.angleTo(pelvisQ) < 0.015)
      hips.copy(pelvisQ)
    }
    for (const leg of [left, right]) {
      assert.ok(leg.contact)
      assert.ok((leg.bend.x - leg.root.x) * direction > 0.04, `knee facing away on match ${foot}`)
      assert.ok((leg.tip.x - leg.end.x) * direction > 0.025, `shoe facing away on match ${foot}`)
    }
    assert.ok(left.bend.distanceTo(right.bend) < 0.42)
    assert.ok(!game.falls && game.moves === 1)
  }
})

test('only a confirmed placement on a one-shoe foothold lifts the old foot and inherits its exact spot', () => {
  for (const [wall, start, foot] of [
    [glass(), 'middle-right', 3],
    [seam(), 'lower-left', 2],
  ] as const) {
    const { game, input, hold, incoming, standing, other, run, land } = aimAtShoe(wall, start, foot)
    run(30)
    assert.ok(standing.contact && standing.tip.equals(hold))
    assert.ok(input.grip(foot === 3))
    assert.ok(standing.contact)
    land(false)
    assert.ok(incoming.tip.equals(hold))
    assert.equal(game.supports[other].touch, null)
    assert.equal(input.selected, other)
  }
})

test('cancelling above a small foothold never displaces the supporting shoe', () => {
  const { game, input, incoming, standing, from, hold, run } = aimAtShoe(glass(), 'middle-right', 3)
  input.cancel()
  run(150)
  assert.ok(standing.contact && standing.tip.equals(hold))
  assert.ok(incoming.contact && incoming.tip.equals(from))
  assert.equal(game.moves + game.falls, 0)
})
