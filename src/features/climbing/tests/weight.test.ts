import assert from 'node:assert/strict'
import test from 'node:test'
import { copperRift, splitPillar } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { lower, upper } from '../anatomy'
import { Climb, step } from '../climb'
import { Steering } from '../steering'

const pillar = splitPillar()
const rift = copperRift()

test('weight shifts smoothly into a lateral handhold, a high shoe and a low outlying step without leaning controls', () => {
  for (const [wall, i, x, y] of [
    [pillar, 0, -0.84, 1.52],
    [rift, 2, -1.04, 0.54],
    [rift, 2, -0.34, -0.36],
    [pillar, 3, 1.25, 0.4],
  ] as const) {
    const game = new Climb(wall, new Belay(wall.height))
    const input = new Steering(game)
    const { pelvis, limbs } = game.pose
    for (let k = 0; k < 120; k++) game.tick()
    const held = limbs.map((c) => c.tip.clone())
    const target = wall.contact(x, y, i >= 2)
    const at = `${wall.face} ${i} at ${x},${y}`
    assert.ok(target.purchase >= 0.54)
    const previous = pelvis.clone()
    const live = limbs[i]
    input.select(i)
    input.point(target)
    for (let k = 0; k < 185; k++) {
      game.tick()
      assert.ok(pelvis.distanceTo(previous) < 1.45 * step, `hips jumped on ${at}`)
      previous.copy(pelvis)
      assert.ok(
        limbs.every((c, j) => j === i || (c.contact && c.tip.equals(held[j]))),
        at,
      )
      assert.ok(Math.abs(live.root.distanceTo(live.bend) - upper[i]) < 1e-6)
      assert.ok(Math.abs(live.end.distanceTo(live.bend) - lower[i]) < 1e-6)
    }
    assert.equal(game.lean.lengthSq(), 0)
    assert.ok(!live.contact && !game.moves)
    assert.ok(
      live.tip.distanceTo(target.point) < 0.04,
      `still ${live.tip.distanceTo(target.point)} m short on ${at}`,
    )
    assert.ok(input.grip(), at)
    for (let k = 0; k < 180; k++) game.tick()
    assert.ok(live.contact && live.tip.equals(target.point), `missed ${at}`)
    assert.ok(
      limbs.every((c, j) => j === i || (c.contact && c.tip.equals(held[j]))),
      at,
    )
    assert.equal(game.moves, 1)
    assert.equal(game.falls, 0)
  }
})

test('cancelling a supported reach restores the stance without a residual lean', () => {
  const game = new Climb(pillar, new Belay(pillar.height))
  const input = new Steering(game)
  for (let k = 0; k < 140; k++) game.tick()
  const { limbs, pelvis } = game.pose
  const at = pelvis.clone()
  const held = limbs.map((c) => c.tip.clone())
  input.select(0)
  input.point(pillar.contact(-0.84, 1.52, false))
  for (let k = 0; k < 180; k++) game.tick()
  assert.ok(pelvis.x < at.x - 0.14)
  input.cancel()
  for (let k = 0; k < 230; k++) game.tick()
  assert.ok(pelvis.distanceTo(at) < 0.01)
  assert.ok(limbs.every((c, i) => c.contact && c.tip.equals(held[i])))
  assert.equal(game.moves + game.falls, 0)
})
