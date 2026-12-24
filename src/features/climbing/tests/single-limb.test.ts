import assert from 'node:assert/strict'
import test from 'node:test'
import { limbs, type Limb } from '../../../core/rig'
import { copperRift, stationFor } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { Climb, step } from '../climb'

const wall = copperRift()

function isolate(only: Limb, rescue: Limb) {
  const climb = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  climb.reset(false, 'lower-left')
  const run = (ticks: number) => {
    for (let t = 0; t < ticks; t++) climb.tick()
  }
  const release = (i: Limb) => {
    climb.lift(i)
    climb.aim(i, null)
    climb.place(i)
  }
  const support = climb.supports[only]
  support.set({ ...support.patch!, grip: 'ledge', purchase: 1 })
  const hold = only === 1 ? wall.contact(-1.62, 1.37, false) : climb.supports[rescue].patch!
  run(120)
  for (const i of limbs) {
    if (i === only || i === rescue) continue
    release(i)
    run(80)
  }
  release(rescue)
  run(4)
  assert.deepEqual(
    limbs.filter((i) => climb.pose.limbs[i].contact),
    [only],
  )
  return { climb, run, hold }
}

for (const [only, name, rescue] of [
  [0, 'left hand', 1],
  [1, 'right hand', 0],
  [2, 'left foot', 0],
  [3, 'right foot', 1],
] as const) {
  const hand = only < 2

  test(`the ${name} alone wobbles and slips even on a strong ledge, then the rope catches`, () => {
    const { climb, run } = isolate(only, rescue)
    const limb = climb.pose.limbs[only]
    const start = climb.time
    let shaky = 0,
      warning = 0,
      urgent = 0
    while (limb.contact && climb.time - start < 5) {
      climb.tick()
      if (hand && climb.time - start < 0.8) assert.equal(climb.pose.panic, 0)
      if (limb.strain > 0.5) shaky += step
      if (climb.pose.panic > 0.15) warning += step
      if (climb.pose.panic > 0.8) urgent += step
    }
    const duration = climb.time - start
    assert.ok(hand ? duration > 2.5 && duration < 5 : duration > 0.55 && duration < 1, `${duration}s`)
    assert.ok(shaky > 0.35 && warning > 0.35 && urgent > 0.08, JSON.stringify({ shaky, warning, urgent }))
    if (hand) assert.ok(limb.fatigue > 0.5)
    climb.tick()
    assert.equal(climb.status, 'falling')
    run(180)
    assert.equal(climb.status, 'caught')
    assert.equal(climb.falls, 1)
    assert.ok(climb.pose.panic < 0.01)
  })

  test(`regaining a hand saves the ${name} without losing the original hold`, () => {
    const { climb, run, hold } = isolate(only, rescue)
    const original = climb.supports[only].patch
    run(hand ? 264 : 30)
    assert.ok(climb.pose.panic > 0.15)
    climb.lift(rescue)
    climb.aim(rescue, hold)
    climb.place(rescue)
    run(600)
    assert.equal(climb.falls, 0)
    assert.equal(climb.supports[only].patch, original)
    assert.equal(climb.supports[rescue].patch, hold)
    assert.ok(climb.pose.panic < 0.01)
  })
}
