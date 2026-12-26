import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  book,
  copperRift,
  glass,
  needleGate,
  rock,
  seam,
  splitPillar,
  stationFor,
  sundial,
  switchback,
} from '../../../../tests/granite'
import {
  bookLeft,
  bookRight,
  glassLeft,
  glassRight,
  seamLeft,
  seamRight,
  switchbackLeft,
  switchbackRight,
} from './lines'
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
  assert.equal(Boolean(climb.summit), false)
  assert.equal(climb.clipPiton(), false)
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
  assert.equal(climb.status, 'climbing', 'reaching the top holds does not clip the rope')
  assert.ok(!events.includes('finish'))
  const target = climb.summit
  assert.ok(target, `${wall.face} ${guest ? 'west' : 'east'} line has no reachable piton`)
  assert.equal(target.point.x < 0, guest)
  assert.ok(!belay.line().some((p) => p.equals(target.point)))
  assert.ok(climb.clipPiton())
  assert.equal(climb.moving, target.hand)
  assert.equal(climb.clipPiton(), false)
  for (let k = 0; k < 120; k++) climb.tick()
  assert.equal(climb.status, 'sent')
  assert.ok(climb.pose.limbs[target.hand].tip.distanceTo(target.point) < 0.012)
  assert.ok(belay.line().some((p) => p.equals(target.point)))
  assert.equal(climb.clipPiton(), false)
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

function ascend(wall: typeof rock, route: typeof moves, guest = false) {
  for (const [i, x, y] of route) {
    const patch = wall.contact(x, y, i >= 2)
    assert.ok(
      patch.grip !== 'none' && patch.purchase >= 0.56,
      `${wall.face} at ${x}, ${y}: ${patch.purchase}`,
    )
  }
  return traverse(60, wall, route, guest)
}

test('Sundial Arête climbs beside the projecting prow without hitting it', () => {
  ascend(sundial(), [
    [2, -0.35, 0.46],
    [3, 0.51, 0.65],
    [0, -0.19, 1.954],
    [1, 0.48, 1.954],
    [2, -0.358, 1.029],
    [3, 0.428, 1.173],
    [0, -0.092, 2.244],
    [1, 0.565, 2.283],
    [2, -0.306, 1.4],
    [3, 0.498, 1.572],
    [0, -0.048, 2.67],
    [1, 0.59, 2.66],
    [2, -0.19, 1.936],
    [3, 0.54, 1.916],
    [0, -0.097, 3.014],
    [1, 0.526, 3.101],
    [2, -0.096, 2.235],
    [3, 0.45, 2.303],
    [0, 0.064, 3.426],
    [1, 0.48, 3.438],
    [2, -0.048, 2.67],
    [3, 0.48, 2.621],
    [0, 0.12, 3.83],
    [1, 0.396, 3.767],
    [2, -0.092, 2.948],
    [3, 0.51, 3.084],
    [0, 0.065, 4.092],
    [1, 0.263, 4.158],
    [3, 0.42, 3.468],
    [2, 0.005, 3.35],
    [0, -0.092, 4.538],
    [1, 0.274, 4.468],
  ])
})

test('the other climber can ascend the west side of Sundial on exposed edges', () => {
  ascend(
    sundial(),
    [
      [2, -1.391, 0.584],
      [3, -0.88, 0.857],
      [0, -1.166, 2.164],
      [1, -0.708, 2.278],
      [2, -1.4, 1.098],
      [3, -0.828, 1.231],
      [0, -1.208, 2.549],
      [1, -0.851, 2.49],
      [2, -1.393, 1.75],
      [3, -0.827, 1.725],
      [0, -1.316, 2.944],
      [1, -0.704, 2.86],
      [2, -1.278, 2.116],
      [3, -0.741, 1.87],
      [0, -1.268, 3.332],
      [1, -0.85, 3.37],
      [2, -1.246, 2.544],
      [3, -0.829, 2.501],
      [0, -1.122, 3.749],
      [1, -0.883, 3.741],
      [2, -1.29, 2.943],
      [3, -0.711, 2.943],
      [0, -1.275, 4.034],
      [1, -0.63, 4.031],
      [2, -1.289, 3.321],
      [0, -1.269, 4.48],
      [1, -0.927, 4.528],
    ],
    true,
  )
})

test('the high exit of Needle Gate is out of reach from the middle stance but accessible by stepping up via the left crimp', () => {
  const gate = needleGate()
  const climber = new Climb(gate, new Belay(gate.height, stationFor(gate)))
  climber.reset(false, 'middle-right')
  for (let i = 0; i < 120; i++) climber.tick()
  const exit = gate.contact(0.451, 3.444, false)
  assert.equal(climber.preview(1, exit), 'out')
  ascend(gate, [
    [2, -0.366, 0.478],
    [3, 0.51, 0.65],
    [0, -0.206, 1.912],
    [1, 0.48, 1.93],
    [2, -0.14, 1.08],
    [3, 0.553, 0.885],
    [0, -0.108, 2.292],
    [1, 0.565, 2.283],
    [2, -0.254, 1.398],
    [3, 0.498, 1.578],
    [0, -0.048, 2.67],
    [1, 0.59, 2.66],
    [2, -0.12, 1.942],
    [3, 0.524, 1.904],
    [0, -0.105, 3.057],
    [1, 0.451, 3.444],
    [2, 0, 2.319],
    [3, 0.432, 2.26],
    [0, 0.305, 3.472],
    [2, -0.048, 2.67],
    [3, 0.59, 2.66],
    [0, 0.12, 3.83],
    [1, 0.396, 3.767],
    [2, -0.088, 3.064],
    [3, 0.522, 3.124],
    [0, 0.048, 4.085],
    [1, 0.348, 4.17],
    [3, 0.487, 3.437],
    [0, -0.085, 4.452],
    [1, 0.291, 4.523],
  ])
})

test('the second climber can follow the diagonal west lip past the chimney and finish', () => {
  ascend(
    needleGate(),
    [
      [2, -1.431, 0.608],
      [3, -0.896, 0.827],
      [0, -1.246, 2.062],
      [1, -0.904, 2.342],
      [2, -1.416, 1.134],
      [3, -0.796, 1.315],
      [0, -1.208, 2.549],
      [1, -0.923, 2.37],
      [2, -1.393, 1.744],
      [3, -1, 1.749],
      [1, -0.955, 2.97],
      [0, -1.372, 2.962],
      [3, -0.869, 2.309],
      [2, -1.228, 2.057],
      [0, -1.268, 3.332],
      [1, -0.965, 3.38],
      [0, -1.103, 3.755],
      [2, -1.235, 2.544],
      [3, -0.946, 2.374],
      [1, -0.979, 3.795],
      [2, -1.322, 2.943],
      [3, -0.959, 2.966],
      [0, -1.283, 4.022],
      [1, -0.63, 4.043],
      [2, -1.298, 3.326],
      [3, -0.81, 3.343],
      [0, -1.269, 4.468],
      [1, -0.927, 4.468],
    ],
    true,
  )
})

test('Switchback goes down and right around the blank slab before returning to the upper break', () => {
  ascend(switchback(), switchbackRight)
})

test('a partner can reach the anchor up Switchback’s west slope', () => {
  ascend(switchback(), switchbackLeft, true)
})

test('Pale Glass can be climbed by moving left of the smooth slab and reusing crimps as footholds', () => {
  ascend(glass(), glassRight)
})

test('a partner can follow the sparse flakes up the left side of Pale Glass', () => {
  ascend(glass(), glassLeft, true)
})

test('Black Book climbs from the inside corner diagonally out on narrow edges', () => {
  ascend(book(), bookRight)
})

test('a partner can climb the broken west face of Black Book without crossing into the corner', () => {
  ascend(book(), bookLeft, true)
})

test('Golden Seam offers no hold through the roof from the last hand jam, so the line leaves left and returns above it', () => {
  const wall = seam()
  const climber = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  const steering = new Steering(climber)
  const wait = () => {
    for (let i = 0; i < 60; i++) climber.tick()
  }
  wait()
  const jammed = seamRight.findIndex(([i, x]) => i === 1 && x < 0)
  for (const [i, x, y] of seamRight.slice(0, jammed)) {
    steering.select(i)
    steering.point(wall.contact(x, y, i >= 2))
    wait()
    assert.ok(steering.grip())
    wait()
  }
  const { tip, grip } = climber.pose.limbs[1]
  assert.ok(grip === 'jam' && tip.y > 2.6 && climber.falls === 0)
  const ways: string[] = []
  for (let x = 0.1; x < 1.1; x += 0.02) {
    for (let y = 2.94; y < 4.2; y += 0.02) {
      const hold = wall.contact(x, y, false)
      if (hold.purchase < 0.44) continue
      if (climber.preview(0, hold) !== 'out' || climber.preview(1, hold) !== 'out')
        ways.push(`${x.toFixed(2)}, ${y.toFixed(2)}: ${hold.purchase.toFixed(2)}`)
    }
  }
  assert.deepEqual(ways, [])
  ascend(wall, seamRight)
})

test('a partner can climb the left side of Golden Seam between its smooth panels', () => {
  ascend(seam(), seamLeft, true)
})
