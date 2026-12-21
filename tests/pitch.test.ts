import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rock, station } from './granite'
import { Climb, step } from '../src/climb'
import { Belay } from '../src/features/rope'
import { limbs } from '../src/core/rig'
import { lower, upper } from '../src/anatomy'
import { Steering } from '../src/steering'
import { moves } from '../tools/take.mjs'

// This is a repeatable traversal with physical constraints, separate from the
// end-to-end mouse test. No calls to set position, attach, finish or score.
function traverse(fps: number) {
  const events: string[] = []
  const belay = new Belay(rock.height, station)
  const climb = new Climb(rock, belay, (cue, _p, _power, i) => events.push(cue + (i ?? '')))
  const steering = new Steering(climb)
  let frame = 0,
    ticks = 0,
    boneError = 0,
    padError = 0,
    intrusion = 0,
    span = 0,
    jump = 0
  let armRoom = 1,
    elbowDrop = 1,
    kneeRise = 1,
    wristAngle = 0
  const last = climb.pose.limbs.map((c) => c.bend.clone())
  const run = (seconds: number, steer?: (t: number) => void) => {
    const start = ticks
    frame += Math.round(seconds * fps)
    while (ticks < Math.round(frame / fps / step)) {
      ticks++
      steer?.((ticks - start) * step)
      climb.tick()
      for (const i of limbs) {
        const a = climb.pose.limbs[i]
        boneError = Math.max(
          boneError,
          Math.abs(a.root.distanceTo(a.bend) - upper[i]),
          Math.abs(a.end.distanceTo(a.bend) - lower[i]),
        )
        if (a.contact) padError = Math.max(padError, Math.abs(rock.height(a.tip.x, a.tip.y) - a.tip.z))
        if (i < 2) {
          armRoom = Math.min(armRoom, a.bend.distanceTo(climb.pose.limbs[i + 2].bend))
          if (a.contact) {
            span = Math.max(span, a.tip.distanceTo(a.end))
            elbowDrop = Math.min(elbowDrop, a.end.y - a.bend.y)
            wristAngle = Math.max(wristAngle, a.end.clone().sub(a.bend).angleTo(a.tip.clone().sub(a.end)))
          }
        } else if (a.contact) kneeRise = Math.min(kneeRise, a.bend.y - a.end.y)
        intrusion = Math.max(intrusion, rock.height(a.bend.x, a.bend.y) + (i < 2 ? 0.056 : 0.068) - a.bend.z)
        jump = Math.max(jump, last[i].distanceTo(a.bend))
        last[i].copy(a.bend)
      }
    }
  }
  run(1)
  for (const [n, [i, x, y]] of moves.entries()) {
    const patch = rock.contact(x, y, i >= 2)
    const start = climb.pose.limbs[i].tip.clone()
    steering.select(i)
    run(0.5, (time) => {
      const t = Math.min(1, time / 0.375)
      steering.point(rock.contact(start.x + (x - start.x) * t, start.y + (y - start.y) * t, i >= 2))
    })
    const c = climb.pose.limbs[i]
    assert.ok(!c.contact && c.tip.distanceTo(patch.point) < 0.05, `Limb ${i} not following on move ${n + 1}`)
    assert.ok(steering.grip())
    run(0.5)
    assert.ok(
      climb.pose.limbs[i].contact && climb.pose.limbs[i].tip.distanceTo(patch.point) < 0.0001,
      `Miss at ${n + 1}: ${i} ${x}, ${y}, ${patch.grip} ${patch.purchase}; ${events.slice(-4)}`,
    )
  }
  run(1)
  assert.equal(climb.status, 'sent')
  assert.equal(climb.moves, moves.length)
  assert.equal(climb.falls, 0)
  assert.equal(events.filter((name) => name === 'finish').length, 1)
  assert.ok(padError < 1e-6, `planted contact drifted ${padError}m`)
  assert.ok(boneError < 1e-6, `segment error ${boneError}m`)
  if (fps === 30)
    console.log({ padError, boneError, intrusion, span, jump, armRoom, elbowDrop, kneeRise, wristAngle })
  assert.ok(intrusion < 0.005, `elbow/knee penetration ${intrusion}m`)
  assert.ok(span < 0.176, `hand stretched to ${span}m`)
  assert.ok(jump < 0.088, `joint popped ${jump}m in one tick`)
  assert.ok(armRoom > 0.125, `elbow and knee centres only ${armRoom}m apart`)
  assert.ok(elbowDrop > 0.045 && wristAngle < Math.PI / 3, `inverted pull: ${elbowDrop}m, ${wristAngle} rad`)
  assert.ok(kneeRise > 0.12, `folded shin: knee only ${kneeRise}m above ankle`)
  return { hip: climb.pose.pelvis.toArray(), events }
}

test('same ascent at 30, 60 and 144 Hz, with stationary contacts and constant limb lengths', () => {
  const a = traverse(30)
  assert.deepEqual(traverse(60), a)
  assert.deepEqual(traverse(144), a)
})
