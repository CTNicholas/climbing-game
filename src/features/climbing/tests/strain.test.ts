import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import type { Limb } from '../../../core/rig'
import { rock, station } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { Climb, step } from '../climb'
import { lower, upper } from '../anatomy'

function stance() {
  const climb = new Climb(rock, new Belay(rock.height, station))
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

test('load on a poor grip makes only that arm tremble around a fixed fingertip, easing when unloaded', () => {
  const { climb, run } = stance()
  const [arm, good] = climb.pose.limbs
  const grip = climb.supports[0].patch!
  const tip = arm.tip.clone()
  climb.supports[0].set({ ...grip, grip: 'sloper', purchase: 0.26 })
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

test('a forced slip warns with a visible limb tremor before the shot tightens, then fades on the rope', () => {
  for (const feet of [true, false]) {
    const { climb, run, release } = stance()
    if (feet) release(0)
    else {
      release(2)
      run(100)
      release(3)
    }
    run(100)
    if (!feet) {
      const hand = climb.supports[0]
      hand.set({ ...hand.patch!, purchase: 0.45 })
    }
    release(1)
    const released = climb.time
    const p = climb.pose
    const limb = p.limbs[feet ? 3 : 0]
    let shaky = 0,
      warning = 0,
      peak = 0
    for (let k = 0; k < 360 && !climb.falls; k++) {
      climb.tick()
      if (p.panic > 0.15) {
        assert.ok(shaky >= 0.08)
        warning += step
      }
      if (limb.contact && limb.strain > 0.18) shaky += step
      peak = Math.max(peak, p.panic)
    }
    assert.equal(climb.falls, 1)
    const delay = climb.time - released
    assert.ok(delay > 1 && delay < 1.18, `fell after ${delay}s on ${feet ? 'two feet' : 'one hand'}`)
    assert.ok(
      shaky >= 0.42 && warning > 0.58 && warning < 0.85 && peak > 0.8,
      JSON.stringify({ feet, shaky, warning, peak }),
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

test('a late reach can still save the stance almost a second after the last hand comes off', () => {
  const { climb, run, release } = stance()
  const hold = climb.supports[1].patch!
  release(0)
  run(60)
  release(1)
  run(60)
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
