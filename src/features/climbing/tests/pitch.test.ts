import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copperRift, rock, splitPillar, stationFor } from '../../../../tests/granite'
import { Climb, step } from '../climb'
import { Belay } from '../../rope'
import { limbs } from '../../../core/rig'
import { lower, upper } from '../anatomy'
import { Steering } from '../steering'
import { moves } from '../../../../tools/take.mjs'

function traverse(fps: number, wall = rock, route = moves, guest = false) {
  const events: string[] = []
  const belay = new Belay(wall.height, stationFor(wall))
  const climb = new Climb(wall, belay, (cue, _p, _power, i) => events.push(cue + (i ?? '')))
  if (guest) climb.reset(true)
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
        if (a.contact) padError = Math.max(padError, Math.abs(wall.height(a.tip.x, a.tip.y) - a.tip.z))
        if (i < 2) {
          armRoom = Math.min(armRoom, a.bend.distanceTo(climb.pose.limbs[i + 2].bend))
          if (a.contact) {
            span = Math.max(span, a.tip.distanceTo(a.end))
            elbowDrop = Math.min(elbowDrop, a.end.y - a.bend.y)
            wristAngle = Math.max(wristAngle, a.end.clone().sub(a.bend).angleTo(a.tip.clone().sub(a.end)))
          }
        } else if (a.contact) kneeRise = Math.min(kneeRise, a.bend.y - a.end.y)
        intrusion = Math.max(intrusion, wall.height(a.bend.x, a.bend.y) + (i < 2 ? 0.056 : 0.068) - a.bend.z)
        jump = Math.max(jump, last[i].distanceTo(a.bend))
        last[i].copy(a.bend)
      }
    }
  }
  run(1)
  for (const [n, [i, x, y]] of route.entries()) {
    const patch = wall.contact(x, y, i >= 2)
    const start = climb.pose.limbs[i].tip.clone()
    steering.select(i)
    run(0.5, (time) => {
      const t = Math.min(1, time / 0.375)
      steering.point(wall.contact(start.x + (x - start.x) * t, start.y + (y - start.y) * t, i >= 2))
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
  assert.equal(climb.moves, route.length)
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

test('Split Pillar can be climbed from the bottom past the projecting wedges to the belay', () => {
  traverse(60, splitPillar(), [
    [2, -0.4, 0.47],
    [3, 0.405, 0.67],
    [0, -0.099, 1.91],
    [1, 0.525, 1.925],
    [2, -0.312, 1.011],
    [3, 0.451, 1.164],
    [0, -0.065, 2.285],
    [1, 0.57, 2.28],
    [2, -0.294, 1.4],
    [3, 0.498, 1.578],
    [0, -0.048, 2.67],
    [1, 0.59, 2.66],
    [2, -0.19, 1.805],
    [3, 0.542, 1.895],
    [0, 0.025, 3.032],
    [1, 0.59, 3.06],
    [2, -0.065, 2.235],
    [3, 0.52, 2.315],
    [0, 0.04, 3.45],
    [1, 0.463, 3.427],
    [2, -0.08, 2.545],
    [3, 0.596, 2.641],
    [0, 0.14, 3.81],
    [1, 0.396, 3.767],
    [2, -0.12, 2.895],
    [3, 0.61, 3.034],
    [0, 0.098, 4.085],
    [1, 0.287, 4.16],
    [2, -0.145, 3.4],
    [3, 0.542, 3.51],
    [0, -0.091, 4.534],
    [1, 0.226, 4.512],
  ])
})

test('Copper Rift climbs from the split across the sloping rail and back to the upper break', () => {
  traverse(60, copperRift(), [
    [2, -0.35, 0.46],
    [3, 0.51, 0.65],
    [0, -0.182, 1.948],
    [1, 0.48, 1.93],
    [2, -0.31, 1.005],
    [3, 0.42, 1.167],
    [0, -0.1, 2.256],
    [1, 0.565, 2.283],
    [2, -0.306, 1.4],
    [3, 0.498, 1.578],
    [0, -0.048, 2.67],
    [1, 0.59, 2.66],
    [2, -0.19, 1.828],
    [3, 0.54, 1.91],
    [0, 0.158, 3.04],
    [1, 0.67, 3.12],
    [2, -0.081, 2.253],
    [3, 0.52, 2.321],
    [0, 0.04, 3.45],
    [1, 0.52, 3.421],
    [2, -0.08, 2.545],
    [3, 0.588, 2.647],
    [0, 0.12, 3.83],
    [1, 0.396, 3.767],
    [2, -0.12, 2.907],
    [3, 0.61, 3.04],
    [0, 0.098, 4.085],
    [1, 0.287, 4.16],
    [2, -0.145, 3.4],
    [3, 0.542, 3.51],
    [0, -0.09, 4.534],
    [1, 0.31, 4.494],
  ])
})

test('a partner can climb the west bank of Copper Rift from the low bridge to the belay', () => {
  const wall = copperRift()
  assert.ok(wall.height(-0.72, 0.404) > 0.07, 'the first shoe stands above the deep slot')
  traverse(
    60,
    wall,
    [
      [2, -1.399, 0.578],
      [3, -0.88, 0.845],
      [0, -1.166, 2.086],
      [1, -0.752, 2.266],
      [2, -1.4, 1.098],
      [3, -0.796, 1.303],
      [0, -1.24, 2.555],
      [1, -0.851, 2.49],
      [2, -1.401, 1.762],
      [3, -0.827, 1.725],
      [0, -1.38, 2.938],
      [1, -0.792, 2.908],
      [2, -1.401, 2.131],
      [3, -0.746, 2.248],
      [0, -1.268, 3.332],
      [1, -0.85, 3.37],
      [2, -1.31, 2.568],
      [3, -0.829, 2.507],
      [0, -1.09, 3.755],
      [1, -0.819, 3.837],
      [2, -1.29, 2.943],
      [3, -0.687, 2.967],
      [0, -1.283, 4.04],
      [1, -0.63, 4.031],
      [2, -1.322, 3.32],
      [3, -0.818, 3.343],
      [0, -1.277, 4.474],
      [1, -0.935, 4.534],
    ],
    true,
  )
})
