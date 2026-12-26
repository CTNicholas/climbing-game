import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { copperRift, rock, stationFor } from '../../../../tests/granite'
import type { Limb } from '../../../core/rig'
import type { Contact } from '../../rock'
import { Belay } from '../../rope'
import { Climb } from '../climb'
import { Steering } from '../steering'

const rift = copperRift()

function run(climb: Climb, ticks: number) {
  for (let i = 0; i < ticks; i++) climb.tick()
}

function stance(wall = rift) {
  const climb = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  run(climb, 180)
  return climb
}

function place(climb: Climb, i: Limb, target: Contact | null = null) {
  climb.lift(i)
  climb.aim(i, target)
  climb.place(i)
}

test('relaxing eases the hips over loaded shoes without changing holds, scoring or sitting on the rope', () => {
  const climb = stance()
  const { pelvis, limbs } = climb.pose
  const start = pelvis.clone()
  const holds = climb.supports.map((s) => s.patch!)
  const feet = () => climb.supports[2].force.y + climb.supports[3].force.y
  const load = feet()
  assert.equal(climb.relaxing, false)
  assert.ok(climb.setRelaxing(true))
  assert.ok(climb.setRelaxing(true))
  assert.ok(pelvis.equals(start))
  climb.tick()
  assert.ok(pelvis.distanceTo(start) < 0.003)
  run(climb, 180)
  assert.ok(climb.relaxing && climb.status === 'climbing')
  assert.ok(pelvis.distanceTo(start) > 0.035)
  assert.ok(feet() > load + 40, `shoe load ${load} → ${feet()} N`)
  for (const [i, hold] of holds.entries()) {
    assert.equal(climb.supports[i].patch, hold)
    assert.ok(limbs[i].contact && limbs[i].tip.equals(hold.point))
  }
  assert.equal(climb.moves, 0)
  assert.equal(climb.falls, 0)
  assert.ok(climb.setRelaxing(false))
  assert.ok(climb.setRelaxing(false))
  assert.equal(climb.relaxing, false)
  run(climb, 180)
  assert.ok(pelvis.distanceTo(start) < 0.01)
})

test('resting on sound feet relieves tired arms and legs faster than waiting', () => {
  const idle = stance()
  const rested = stance()
  for (const climb of [idle, rested]) {
    for (const limb of climb.pose.limbs) limb.fatigue = 0.6
  }
  assert.ok(rested.setRelaxing(true))
  run(idle, 300)
  run(rested, 300)
  for (const [i, limb] of rested.pose.limbs.entries()) {
    const saved = idle.pose.limbs[i].fatigue - limb.fatigue
    assert.ok(limb.contact && saved > (i < 2 ? 0.1 : 0.025), `limb ${i}: saved ${saved}`)
  }
})

test('resting during a slip warning saves the same weak hand and opposite shoe from a hard lean', () => {
  const leaning = stance(rock)
  const saved = stance(rock)
  const grip = rock.contact(0.56, 1.323, false)
  const foot = saved.supports[2].patch
  for (const climb of [leaning, saved]) {
    place(climb, 1, grip)
    run(climb, 72)
    place(climb, 0)
    run(climb, 72)
    place(climb, 3)
    run(climb, 72)
    climb.lean.x = 1
    run(climb, 200)
    assert.ok(climb.pose.panic > 0.4)
  }
  assert.ok(saved.setRelaxing(true))
  assert.equal(saved.lean.x, 0)
  assert.equal(saved.pose.panic, leaning.pose.panic)
  run(leaning, 420)
  run(saved, 420)
  assert.equal(leaning.falls, 1)
  assert.equal(saved.falls, 0)
  assert.equal(saved.moves, 1)
  assert.equal(saved.pose.panic, 0)
  assert.equal(saved.supports[1].patch, grip)
  assert.equal(saved.supports[2].patch, foot)
})

for (const [support, released] of [
  ['two shoes', [0, 1]],
  ['one shoe', [0, 2, 1]],
  ['one hand', [2, 3, 1]],
] as const) {
  test(`rest buys time on ${support} but repeated taps cannot restart the slip`, (t) => {
    function timeLeft(mode: 'idle' | 'rest' | 'repeat') {
      const climb = stance(rock)
      for (const i of released) {
        place(climb, i)
        if (i !== 1) run(climb, 100)
      }
      for (let i = 0; i < 600 && climb.pose.panic < 0.2; i++) climb.tick()
      assert.ok(climb.pose.panic >= 0.2)
      const start = climb.time
      if (mode !== 'idle') assert.ok(climb.setRelaxing(true))
      while (climb.pose.limbs.some((limb) => limb.contact) && climb.time - start < 6) {
        if (mode === 'repeat') {
          assert.ok(climb.setRelaxing(false))
          assert.ok(climb.setRelaxing(true))
        }
        climb.tick()
      }
      climb.tick()
      assert.equal(climb.status, 'falling')
      assert.equal(climb.falls, 1)
      assert.equal(climb.relaxing, false)
      return climb.time - start
    }
    const idle = timeLeft('idle')
    const rest = timeLeft('rest')
    t.diagnostic(`warning to fall: ${idle.toFixed(2)}s idle, ${rest.toFixed(2)}s resting`)
    assert.ok(rest > idle + 0.2 && rest < idle + 1.5)
    assert.equal(timeLeft('repeat'), rest)
  })
}

test('wall rest ends on release or reset and cannot catch a fall or override a rope rest', () => {
  const climb = stance()
  assert.ok(climb.setRelaxing(true))
  climb.letGo()
  assert.equal(climb.relaxing, false)
  assert.equal(climb.setRelaxing(true), false)
  climb.tick()
  assert.equal(climb.status, 'falling')
  assert.equal(climb.setRelaxing(true), false)
  run(climb, 180)
  assert.equal(climb.status, 'caught')
  assert.equal(climb.setRelaxing(true), false)
  climb.reset()
  assert.ok(climb.setRelaxing(true))
  climb.reset()
  assert.equal(climb.relaxing, false)
  run(climb, 180)
  assert.ok(climb.setRelaxing(true))
  assert.ok(climb.sit(climb.pose.limbs[1].tip.clone()))
  assert.equal(climb.status, 'resting')
  assert.equal(climb.relaxing, false)
  assert.equal(climb.setRelaxing(true), false)
  assert.ok(climb.stand())
  run(climb, 180)
  assert.equal(climb.status, 'climbing')
  assert.equal(climb.relaxing, false)
})

test('new steering ends rest; toggling during a return or landing preserves the hold and undo', () => {
  const climb = stance(rock)
  const input = new Steering(climb)
  const original = climb.supports[0].patch
  const target = rock.contact(-0.222, 1.525, false)
  assert.ok(climb.setRelaxing(true))
  input.cancel()
  input.select(0)
  assert.ok(climb.relaxing)
  assert.ok(input.point(target))
  assert.equal(climb.relaxing, false)
  run(climb, 18)
  input.cancel()
  assert.equal(climb.moving, 0)
  assert.ok(climb.setRelaxing(true))
  assert.ok(climb.setRelaxing(false))
  assert.ok(climb.setRelaxing(true))
  run(climb, 120)
  assert.ok(climb.relaxing)
  assert.equal(climb.supports[0].patch, original)
  assert.equal(climb.moves, 0)

  input.select(0)
  assert.ok(input.point(target))
  run(climb, 8)
  assert.ok(input.release(true))
  assert.ok(climb.setRelaxing(true))
  assert.ok(input.reopen(null))
  assert.equal(climb.relaxing, false)
  assert.ok(input.release(true))
  assert.ok(climb.setRelaxing(true))
  run(climb, 120)
  assert.ok(climb.relaxing)
  assert.equal(climb.supports[0].patch, target)
  assert.equal(climb.moves, 1)
  climb.undo()
  assert.equal(climb.relaxing, false)
  run(climb, 120)
  assert.equal(climb.supports[0].patch, original)
  assert.equal(climb.moves, 0)
})

test('lean and push inputs leave rest, and a launch must settle before resting again', () => {
  const climb = stance()
  assert.ok(climb.setRelaxing(true))
  climb.lean.y = 1
  climb.tick()
  assert.equal(climb.relaxing, false)
  assert.equal(climb.lean.y, 1)
  assert.ok(climb.setRelaxing(true))
  climb.charging = true
  climb.tick()
  assert.equal(climb.relaxing, false)
  assert.ok(climb.charge > 0)
  climb.push()
  assert.equal(climb.setRelaxing(true), false)
  run(climb, 90)
  assert.ok(climb.setRelaxing(true))
  climb.charging = true
  climb.push()
  assert.equal(climb.relaxing, false)
})

test('wall rest never interrupts a cam draw or a hand working on the gear', () => {
  const climb = stance()
  const hold = climb.supports[0].patch!
  const aim = rift.contact(0.14, 1.25, false)
  assert.ok(climb.setRelaxing(true))
  climb.drawCam(0, 0, new Vector3(-0.12, 0, 0), aim)
  assert.equal(climb.relaxing, false)
  assert.equal(climb.setRelaxing(true), false)
  assert.equal(climb.drawing?.hand, 0)
  climb.cancelInput()
  assert.ok(climb.setRelaxing(true))
  climb.handle(0, aim.point)
  assert.equal(climb.relaxing, false)
  assert.equal(climb.setRelaxing(true), false)
  run(climb, 36)
  assert.equal(climb.moving, 0)
  assert.equal(climb.setRelaxing(true), false)
  run(climb, 120)
  assert.equal(climb.supports[0].patch, hold)
  assert.ok(climb.setRelaxing(true))
})
