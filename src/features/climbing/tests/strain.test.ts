import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import type { Limb } from '../../../core/rig'
import { allPitches, copperRift, rock, stationFor } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { Climb, step } from '../climb'
import { lower, upper } from '../anatomy'
import { Steering } from '../steering'

const rift = copperRift()

function stance(wall = rock) {
  const climb = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) climb.tick()
  }
  const release = (i: Limb) => {
    climb.lift(i)
    climb.aim(i, null)
    climb.place(i)
  }
  run(180)
  return { climb, run, release }
}

function loseBalance(rescue: 1 | 2, wall = rock) {
  const { climb, run, release } = stance(wall)
  const hold = climb.supports[rescue].patch!
  if (rescue === 1) release(0)
  else {
    release(2)
    run(100)
    release(3)
  }
  run(100)
  if (rescue === 2) {
    const hand = climb.supports[0]
    hand.set({ ...hand.patch!, purchase: 0.45 })
  }
  release(1)
  return { climb, run, hold }
}

test('a poor hand or shoe settles quietly, trembles under transferred weight and steadies on the same hold', () => {
  for (const [wall, i, x, y, lift] of [
    [rift, 1, 0.56, 1.323, 3],
    [rift, 3, 0.176, 0.291, 2],
    [rock, 2, -0.506, -0.037, 3],
  ] as const) {
    const { climb, run } = stance(wall)
    const limb = climb.pose.limbs[i]
    const hold = wall.contact(x, y, i >= 2)
    assert.ok(hold.purchase < (i < 2 ? 0.44 : 0.54))
    climb.lift(i)
    climb.aim(i, hold)
    run(65)
    climb.place(i)
    for (let t = 0; t < 180; t++) {
      climb.tick()
      assert.equal(limb.strain, 0, `limb ${i} shook on placement at tick ${t}`)
    }
    const resting = limb.load
    assert.ok(limb.contact && limb.tip.equals(hold.point) && resting > 50)
    climb.lift(lift)
    run(6)
    assert.ok(limb.strain < 0.02)
    run(78)
    assert.ok(limb.load > resting + 30 && limb.strain > 0.3, `limb ${i}: ${limb.load} N, ${limb.strain}`)
    climb.cancelInput()
    run(95)
    assert.ok(limb.contact && limb.tip.equals(hold.point) && Math.abs(limb.load - resting) < 10)
    assert.ok(limb.strain < 0.02)
    assert.equal(climb.falls, 0)
  }
})

test('lifting a leg that does not load the weak hand does not keep it shaking across repeated steps', () => {
  const { climb, run } = stance(rift)
  const hand = climb.pose.limbs[0]
  climb.lift(0)
  climb.aim(0, rift.contact(0.387, 1.387, false))
  run(65)
  climb.place(0)
  run(130)
  const load = hand.load
  for (let count = 0; count < 3; count++) {
    climb.lift(2)
    run(120)
    assert.ok(Math.abs(hand.load - load) < 10 && hand.strain < 0.02)
    climb.cancelInput()
    run(180)
    assert.ok(hand.contact && hand.strain < 0.02)
  }
})

test('load on a poor grip makes only that arm tremble around a fixed fingertip, easing when unloaded', () => {
  const { climb, run } = stance()
  const [arm, good] = climb.pose.limbs
  const grip = climb.supports[0].patch!
  const tip = arm.tip.clone()
  climb.supports[0].set({ ...grip, grip: 'sloper', purchase: 0.26 })
  run(120)
  climb.lift(3)
  run(50)
  let distance = 0,
    turns = 0
  const prev = arm.bend.clone()
  const last = new Vector3(),
    delta = new Vector3()
  for (let i = 0; i < 90; i++) {
    climb.tick()
    assert.ok(arm.contact && arm.tip.equals(tip) && arm.load > 50)
    assert.ok(arm.strain > 0.25 && good.strain < 0.1)
    assert.ok(Math.abs(arm.root.distanceTo(arm.bend) - upper[0]) < 0.0001)
    assert.ok(Math.abs(arm.end.distanceTo(arm.bend) - lower[0]) < 0.0001)
    delta.subVectors(arm.bend, prev)
    if (delta.dot(last) < 0) turns++
    distance += delta.length()
    last.copy(delta)
    prev.copy(arm.bend)
  }
  assert.ok(turns >= 4 && distance > 0.035 && distance < 0.32, `${turns} turns over ${distance} m`)
  assert.equal(climb.pose.panic, 0)
  climb.supports[0].set(grip)
  run(100)
  assert.ok(arm.strain < 0.03)
  assert.equal(climb.falls, 0)
})

test('a weak hand can wobble through a long opposite reach while the shoes take most of the weight', () => {
  for (const [hand, x, y] of [
    [1, 0.56, 1.323],
    [0, 0.387, 1.387],
  ] as const) {
    const { climb, run } = stance()
    const hold = rock.contact(x, y, false)
    const other = hand === 0 ? 1 : 0
    const backup = climb.supports[other].patch!
    const arm = climb.pose.limbs[hand]
    assert.equal(hold.grip, 'sloper')
    climb.lift(hand)
    climb.aim(hand, hold)
    run(80)
    climb.place(hand)
    run(100)
    assert.ok(arm.contact && arm.tip.equals(hold.point))
    climb.lift(other)
    climb.aim(other, rock.contact(backup.point.x + (other ? 0.18 : -0.18), backup.point.y + 0.24, false))
    run(80)
    const [, , left, right] = climb.pose.limbs
    assert.ok(left.load + right.load > 500 && arm.strain > 0.35)
    for (let i = 0; i < 1200; i++) {
      climb.tick()
      assert.ok(arm.contact && arm.tip.equals(hold.point), `hand ${hand} slipped after ${i} ticks`)
      assert.equal(climb.pose.panic, 0)
    }
    climb.cancelInput()
    run(120)
    assert.ok(climb.pose.limbs[other].tip.equals(backup.point))
    assert.ok(climb.pose.limbs.every((c) => c.contact))
    assert.equal(climb.falls, 0)
  }
})

test('a forced slip gives nearly two seconds of warning, with a short final surge that fades on the rope', () => {
  for (const feet of [true, false]) {
    const { climb, run } = loseBalance(feet ? 1 : 2)
    const released = climb.time
    const p = climb.pose
    const limb = p.limbs[feet ? 3 : 0]
    let shaky = 0,
      warning = 0,
      urgent = 0,
      peak = 0
    for (let k = 0; k < 360 && !climb.falls; k++) {
      climb.tick()
      if (p.panic > 0.15) {
        assert.ok(shaky >= 0.08)
        warning += step
      }
      if (p.panic > 0.8) urgent += step
      if (limb.contact && limb.strain > 0.18) shaky += step
      peak = Math.max(peak, p.panic)
    }
    assert.equal(climb.falls, 1)
    const delay = climb.time - released
    assert.ok(delay > 2.35 && delay < 2.55, `fell after ${delay}s on ${feet ? 'two feet' : 'one hand'}`)
    assert.ok(
      shaky >= 1.9 && warning > 1.8 && warning < 2.1 && urgent > 0.35 && urgent < 0.64 && peak > 0.95,
      JSON.stringify({ feet, shaky, warning, urgent, peak }),
    )
    assert.ok(p.limbs.every((a) => a.strain === 0))
    run(170)
    assert.equal(climb.status, 'caught')
    assert.ok(p.panic < 0.01)
    climb.reset()
    climb.letGo()
    climb.tick()
    assert.equal(p.panic, 0)
    assert.equal(climb.falls, 1)
  }
})

test('a sound one-arm hang can ride out the initial jolt without a false fall warning', () => {
  const { climb, run, release } = stance()
  for (const i of [2, 3, 1] as const) {
    release(i)
    run(100)
  }
  const arm = climb.pose.limbs[0]
  assert.ok(arm.contact && arm.load > 650 && arm.strain > 0.2)
  assert.equal(climb.pose.panic, 0)
  assert.equal(climb.falls, 0)
})

test('a late reach can still save the stance more than two seconds after the last hand comes off', () => {
  const { climb, run, release } = stance()
  const hold = climb.supports[1].patch!
  release(0)
  run(60)
  release(1)
  run(216)
  climb.lift(1)
  climb.aim(1, hold)
  climb.place(1)
  run(48)
  const [, hand, left, right] = climb.pose.limbs
  assert.ok(!hand.contact && left.contact && right.contact && climb.pose.panic > 0.8)
  run(120)
  assert.ok(hand.contact && hand.tip.equals(hold.point) && left.contact && right.contact)
  assert.equal(climb.falls, 0)
})

test('after a full second to react to the warning, a hand or foot can still reach a rescue hold on every wall', () => {
  for (const load of allPitches) {
    const wall = load()
    for (const rescue of [1, 2] as const) {
      const { climb, run, hold } = loseBalance(rescue, wall)
      const input = new Steering(climb)
      run(66)
      assert.ok(climb.pose.panic > 0.15)
      run(126)
      const where = `${wall.face}, limb ${rescue}`
      assert.equal(climb.status, 'climbing', where)
      assert.ok(climb.pose.panic > 0.25 && !climb.pose.limbs[rescue].contact)
      input.select(rescue)
      assert.ok(input.point(hold))
      run(32)
      assert.ok(input.release(true))
      run(360)
      assert.equal(climb.falls, 0, where)
      const planted = climb.pose.limbs[rescue]
      assert.ok(planted.contact && planted.tip.equals(hold.point) && planted.load > 0, where)
      assert.ok(climb.pose.limbs[rescue === 1 ? 3 : 0].contact, where)
      assert.ok(climb.pose.panic < 0.01 && climb.status === 'climbing', where)
    }
  }
})

test('easing a hard right lean saves the same weak hand and left shoe without a new move', () => {
  const { climb, run, release } = stance()
  const grip = rock.contact(0.56, 1.323, false)
  const foot = climb.supports[2].patch!
  climb.lift(1)
  climb.aim(1, grip)
  climb.place(1)
  run(72)
  release(0)
  run(72)
  release(3)
  run(72)
  climb.lean.x = 1
  run(200)
  assert.ok(climb.pose.panic > 0.4 && climb.pose.limbs[1].contact)
  climb.lean.x = 0
  run(420)
  const [, hand, shoe] = climb.pose.limbs
  assert.ok(hand.contact && hand.tip.equals(grip.point))
  assert.ok(shoe.contact && shoe.tip.equals(foot.point))
  assert.equal(climb.pose.panic, 0)
  assert.equal(climb.falls, 0)
  assert.equal(climb.moves, 1)
})

test('regaining a hand before the toes slip clears the warning and rescues the stance', () => {
  const { climb, run, release } = stance()
  const calm = climb.pose.breathRate
  const hold = climb.supports[1].patch!
  release(0)
  run(60)
  release(1)
  run(49)
  assert.ok(climb.pose.panic > 0 && !climb.falls)
  assert.ok(climb.pose.breathRate > calm + 3, `still calm at ${climb.pose.breathRate}`)
  climb.lift(1)
  climb.aim(1, hold)
  climb.place(1)
  run(220)
  assert.equal(climb.falls, 0)
  assert.ok(climb.pose.limbs[1].contact && climb.pose.panic < 0.01)
  assert.ok(climb.pose.breathRate > calm + 1)
  run(1200)
  assert.ok(climb.pose.breathRate < 15)
  climb.reset()
  assert.equal(climb.pose.breathRate, 12)
})
