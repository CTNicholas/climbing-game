import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Line3, Vector3 } from 'three'
import { copperRift, glass, rock, splitPillar, stationFor } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { lower, upper } from '../anatomy'
import { Climb, step } from '../climb'
import { Steering } from '../steering'

const pillar = splitPillar()

test('a hovering toe tips toward a good edge, eases off away from it and never redirects a step', () => {
  const wall = copperRift()
  for (const [i, x, near, edge, away] of [
    [2, -0.35, 0.52, 0.48, 0.46],
    [3, 0.51, 0.625, 0.665, 0.563],
  ] as const) {
    const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
    const input = new Steering(game)
    const shoe = game.pose.limbs[i]
    const run = (ticks: number) => {
      for (let t = 0; t < ticks; t++) game.tick()
    }
    run(120)
    const neutral = shoe.end.y - shoe.tip.y
    const cue = () => shoe.end.y - shoe.tip.y - neutral
    const target = wall.contact(x, near, true)
    assert.ok(target.purchase < 0.81 && wall.contact(x, edge, true).purchase >= 0.81)
    input.select(i)
    input.point(target)
    run(100)
    assert.ok(!shoe.contact && !shoe.strain && !shoe.load)
    assert.ok(Math.hypot(shoe.tip.x - x, shoe.tip.y - near) < 0.001)
    const tilt = Math.sign(near - edge) * cue()
    assert.ok(tilt > 0.005 && tilt < 0.019, `toe ${i}: ${tilt} m heel change`)
    assert.ok(shoe.end.z > wall.height(shoe.end.x, shoe.end.y))
    input.point(wall.contact(x, away, true))
    run(1)
    assert.ok(Math.abs(cue()) > tilt * 0.6)
    run(90)
    assert.ok(Math.abs(cue()) < 0.001)
    input.point(target)
    run(100)
    assert.ok(input.release(true))
    run(110)
    assert.ok(shoe.contact && shoe.tip.equals(target.point))
    assert.ok(Math.abs(cue()) < 0.0001 && game.moves === 1)
  }
})

test('a shoe clears the projecting blade in both directions and plants on the chosen face', () => {
  const wall = pillar
  for (const drag of [false, true]) {
    const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
    game.reset(false, 'middle-right')
    const input = new Steering(game)
    for (let k = 0; k < 120; k++) game.tick()
    input.select(3)
    for (let k = 0; k < 84; k++) {
      input.drive(0, 1, step)
      game.tick()
    }
    const { tip, end, bend } = game.pose.limbs[3]
    const y = game.movements[3]!.target!.point.y
    const toe = tip.clone(),
      ankle = end.clone(),
      knee = bend.clone()
    const advance = () => {
      game.tick()
      assert.ok(tip.distanceTo(toe) < 0.021, `shoe jumped ${tip.distanceTo(toe)} m at ${tip.x}`)
      assert.ok(end.distanceTo(ankle) < 0.029, `ankle jumped ${end.distanceTo(ankle)} m at ${tip.x}`)
      assert.ok(bend.distanceTo(knee) < 0.055)
      assert.ok(tip.z >= wall.height(tip.x, tip.y) - 0.001)
      toe.copy(tip)
      ankle.copy(end)
      knee.copy(bend)
    }
    for (const x of [0.982, 0.862, 0.966]) {
      const from = game.movements[3]!.target!.point.x
      const direction = Math.sign(x - from)
      for (let k = 1; k <= 120; k++) {
        if (drag) {
          const distance = Math.min(k * 0.006, Math.abs(x - from))
          input.point(wall.contact(from + direction * distance, y, true))
        } else input.drive(direction, 0, step)
        advance()
        if (direction * (x - game.movements[3]!.target!.point.x) <= 0.001) break
      }
      for (let k = 0; k < 60; k++) advance()
      assert.ok(Math.abs(tip.x - x) < 0.01 && Math.abs(tip.y - y) < 0.005, `stuck at ${tip.toArray()}`)
    }
    const landing = game.movements[3]!.target!.point.clone()
    assert.ok(input.release(drag))
    for (let k = 0; k < 90; k++) advance()
    assert.ok(tip.equals(landing) && game.pose.limbs[3].contact)
    assert.ok(game.moves === 1 && !game.falls)
  }
})

test('the heel turns clear of the side of a wedge without kicking back as the toe passes it', () => {
  const wall = pillar
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  game.reset(false, 'middle-right')
  const input = new Steering(game)
  for (let k = 0; k < 120; k++) game.tick()
  input.select(2)
  const { tip, end, bend } = game.pose.limbs[2]
  const ankle = end.clone(),
    knee = bend.clone()
  for (let k = -84; k < 60; k++) {
    input.drive(k < 0 ? 0 : -1, k < 0 ? 1 : 0, step)
    game.tick()
    if (k >= 0) {
      assert.ok(end.distanceTo(ankle) < 0.03, `heel jumped ${end.distanceTo(ankle)} m`)
      assert.ok(bend.distanceTo(knee) < 0.055)
      assert.ok(end.z >= wall.height(end.x, end.y), `ankle in rock at ${end.toArray()}`)
    }
    ankle.copy(end)
    knee.copy(bend)
  }
  assert.ok(tip.x < -0.69)
})

test('a shoe at the reach limit stays outside the rock as it passes a corner', () => {
  for (const [wall, start, up, across] of [
    [rock, 'lower-left', 84, 1],
    [pillar, 'lower-right', 0, -1],
  ] as const) {
    const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
    game.reset(false, start)
    const input = new Steering(game)
    for (let k = 0; k < 120; k++) game.tick()
    input.select(2)
    const { tip } = game.pose.limbs[2]
    const previous = tip.clone()
    for (let k = -up; k < 115; k++) {
      input.drive(k < 0 ? 0 : across, k < 0 ? 1 : 0, step)
      game.tick()
      if (k >= 0) {
        const inside = wall.height(tip.x, tip.y) - tip.z
        assert.ok(inside < 0.003, `${wall.face} toe ${inside} m inside the corner`)
        assert.ok(tip.distanceTo(previous) < 0.022, `shoe jumped at ${tip.toArray()}`)
      }
      previous.copy(tip)
    }
    assert.ok(input.release(false))
    for (let k = 0; k < 160; k++) game.tick()
    assert.ok(game.supports[2].touch && !game.falls)
  }
})

test('a wide stance with low hands lets the legs stand the climber up without losing a contact', () => {
  const wall = pillar
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  const input = new Steering(game)
  const { pelvis, chest, limbs } = game.pose
  for (let k = 0; k < 120; k++) game.tick()
  for (const [i, x, y] of [
    [2, -0.35, 0.58],
    [3, 0.76, 0.75],
    [1, 0.41, 1.51],
    [0, -0.22, 1.32],
  ] as const) {
    const target = wall.contact(x, y, i >= 2)
    input.select(i)
    input.point(target)
    for (let k = 0; k < 90; k++) game.tick()
    assert.ok(input.release(true))
    for (let k = 0; k < 160; k++) game.tick()
    assert.ok(limbs[i].contact && limbs[i].tip.equals(target.point))
  }
  const [, , left, right] = limbs
  const aboveFeet = pelvis.y - (left.tip.y + right.tip.y) / 2
  assert.ok(aboveFeet > 0.35 && aboveFeet < 0.42, `hips only ${aboveFeet} m above the shoes`)
  assert.ok(left.bend.y < left.root.y && right.bend.y < right.root.y + 0.12)
  assert.ok(chest.y - pelvis.y > 0.39 && chest.y - pelvis.y < 0.43)
  assert.ok(left.load + right.load > 500)
  const planted = limbs.map((limb) => limb.tip.clone())
  const standing = pelvis.y
  game.lean.y = -1
  for (let k = 0; k < 120; k++) game.tick()
  assert.ok(pelvis.y < standing - 0.06, 'a deliberate crouch still lowers the climber')
  game.lean.y = 0
  for (let k = 0; k < 180; k++) game.tick()
  assert.ok(Math.abs(pelvis.y - standing) < 0.005)
  assert.ok(limbs.every((limb, i) => limb.contact && limb.tip.equals(planted[i])))
})

test('holding up opens either knee away from the torso through the high step and landing', () => {
  for (const [wall, start, i] of [
    [pillar, 'upper-right', 3],
    [pillar, 'lower-left', 2],
    [pillar, 'upper-left', 2],
    [pillar, 'middle-right', 3],
    [pillar, 'lower-right', 2],
    [rock, 'lower-left', 3],
    [rock, 'upper-right', 2],
  ] as const) {
    const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
    game.reset(false, start)
    const input = new Steering(game)
    for (let k = 0; k < 120; k++) game.tick()
    const limbs = game.pose.limbs
    const { root, bend, end, tip } = limbs[i]
    const anchors = limbs.map((limb) => limb.tip.clone())
    const previous = bend.clone()
    const where = `${wall.face} ${start} foot ${i}`
    input.select(i)
    for (let k = 0; k < 420; k++) {
      if (k < 260) input.drive(0, 1, step)
      if (k === 260) {
        assert.ok(tip.y > anchors[i].y + 0.43 && tip.y > root.y - 0.16, `step cut short: ${where}`)
        const opening = (bend.x - root.x) * (i === 2 ? -1 : 1)
        assert.ok(opening > 0.2, `${where} knee went behind the back, only ${opening} m out to the side`)
        assert.ok(input.release(false))
      }
      game.tick()
      const lift = bend.y - root.y
      assert.ok(lift < 0.27, `${where} knee rose ${lift} m above hip on tick ${k}`)
      assert.ok(bend.y - end.y > 0.12, `shin folded down: ${where}`)
      assert.ok(bend.distanceTo(limbs[i - 2].bend) > 0.15, `elbow collision: ${where}`)
      assert.ok(bend.z - wall.height(bend.x, bend.y) > 0.068, `knee through rock: ${where}`)
      assert.ok(bend.distanceTo(previous) < 0.055, `knee jumped: ${where}`)
      assert.ok(Math.abs(bend.distanceTo(root) - upper[i]) < 1e-6)
      assert.ok(Math.abs(bend.distanceTo(end) - lower[i]) < 1e-6)
      previous.copy(bend)
    }
    assert.ok(game.supports[i].touch && game.moving === null && !game.falls, `miss: ${where}`)
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      const point = tip.clone().lerp(end, fraction)
      assert.ok(point.z >= wall.height(point.x, point.y) - 0.005, `shoe through rock: ${where}`)
    }
    assert.ok(anchors.every((at, j) => i === j || (limbs[j].contact && limbs[j].tip.equals(at))))
  }
})

test('sweeping a high shoe across the body lowers the foot without winding the hips back and forth', () => {
  for (const wall of [rock, pillar]) {
    for (const [start, i, side] of [
      ['lower-right', 3, 1],
      ['upper-right', 3, 1],
      ['lower-left', 2, -1],
      ['middle-left', 3, 1],
    ] as const) {
      const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
      game.reset(false, start)
      const input = new Steering(game)
      for (let k = 0; k < 120; k++) game.tick()
      const { pelvis, pelvisQ, limbs } = game.pose
      const { root, bend, end, tip } = limbs[i]
      const x = pelvis.x,
        y = pelvis.y + 0.24
      const anchors = limbs.map((limb) => limb.tip.clone())
      const previous = pelvisQ.clone()
      const where = `${wall.face} ${start} foot ${i}`
      let travel = 0
      input.select(i)
      for (let k = -80; k < 320; k++) {
        if (k < 200) {
          const across = Math.max(0, Math.min(k / 135, 1))
          input.point(wall.contact(x + side * (0.57 - 1.13 * across), y, true))
        } else if (k === 200) {
          assert.ok(side * (tip.x - pelvis.x) < -0.12 && tip.y < root.y - 0.32, `no crossover: ${where}`)
          assert.ok(input.release(true))
        }
        game.tick()
        if (k >= 0) {
          const turn = previous.angleTo(pelvisQ)
          travel += turn
          assert.ok(turn < step * 1.8, `hip spun at ${turn / step} rad/s: ${where}, ${k}`)
          assert.ok(bend.y > end.y + 0.08, `ankle folded over knee: ${where}, ${k}`)
          assert.ok(bend.z > wall.height(bend.x, bend.y) + 0.06, `knee in rock: ${where}, ${k}`)
          assert.ok(tip.distanceTo(limbs[5 - i].tip) > 0.095, `shoes overlapped: ${where}, ${k}`)
        }
        previous.copy(pelvisQ)
      }
      assert.ok(travel < 1.5, `hips turned ${travel} radians: ${where}`)
      assert.ok(game.supports[i].touch && game.moving === null && !game.falls, `miss: ${where}`)
      assert.ok(anchors.every((at, j) => i === j || (limbs[j].contact && limbs[j].tip.equals(at))))
    }
  }
})

test('either shoe can be placed right beside the other on a high wide foothold, then hold as that foot moves on', () => {
  for (const [wall, start, i, setup, hanging, match, onward] of [
    [
      glass(),
      'middle-right',
      2,
      [
        [0, -0.23, 2.352],
        [1, -0.14, 2.66],
        [3, 0.71, 1.25],
        [2, -0.05, 0.75],
      ],
      0,
      [0.54, 1.27],
      [0.86, 1.12],
    ],
    [
      copperRift(),
      'middle-right',
      2,
      [
        [2, -0.3, 1.2],
        [3, 0.54, 1.91],
      ],
      null,
      [0.42, 1.89],
      [0.72, 1.7],
    ],
    [
      copperRift(),
      'middle-left',
      3,
      [
        [3, -0.75, 1.6],
        [2, -1.401, 2.131],
      ],
      null,
      [-1.241, 2.071],
      [-1.55, 1.95],
    ],
  ] as const) {
    const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
    game.reset(false, start)
    const input = new Steering(game)
    const { pelvis, pelvisQ, limbs } = game.pose
    const other = (5 - i) as 2 | 3
    const where = `${wall.face} foot ${i}`
    const watched = { hips: pelvis.clone(), turn: pelvisQ.clone(), knee: limbs[i].bend.clone() }
    let strict = false
    const run = (ticks: number) => {
      for (let k = 0; k < ticks; k++) {
        game.tick()
        if (strict) {
          const [a, b] = [limbs[2], limbs[3]]
          const apart = new Line3(a.tip, a.end)
          const width = Math.min(
            ...[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const point = b.tip.clone().lerp(b.end, t)
              return apart.closestPointToPoint(point, true, new Vector3()).distanceTo(point)
            }),
          )
          assert.ok(width > 0.085, `shoes ${width} m apart: ${where}, ${k}`)
          assert.ok(pelvis.distanceTo(watched.hips) < step * 1.2, `hips jumped: ${where}, ${k}`)
          assert.ok(pelvisQ.angleTo(watched.turn) < step * 1.8, `hips spun: ${where}, ${k}`)
          assert.ok(limbs[i].bend.distanceTo(watched.knee) < 0.055, `knee jumped: ${where}, ${k}`)
        }
        watched.hips.copy(pelvis)
        watched.turn.copy(pelvisQ)
        watched.knee.copy(limbs[i].bend)
      }
    }
    const drag = (n: 0 | 1 | 2 | 3, x: number, y: number) => {
      const from = limbs[n].tip.clone()
      input.select(n)
      for (let k = 1; k <= 60; k++) {
        const t = k / 60
        input.point(wall.contact(from.x + (x - from.x) * t, from.y + (y - from.y) * t, n >= 2))
        run(1)
      }
      run(80)
    }
    run(120)
    for (const [n, x, y] of setup) {
      drag(n, x, y)
      assert.ok(input.release(true))
      run(110)
      assert.ok(limbs[n].contact, `setup missed: ${where}`)
    }
    if (hanging !== null) {
      input.select(hanging)
      input.point(null)
      assert.ok(input.release(true))
      run(90)
      assert.ok(!limbs[hanging].contact)
    }
    strict = true
    const held = limbs.map((limb) => limb.contact)
    const planted = limbs[other].tip.clone()
    const hips = pelvis.clone()
    const spot = wall.contact(match[0], match[1], true)
    assert.ok(spot.purchase > 0.81 && spot.point.distanceTo(planted) < 0.18)
    drag(i, match[0], match[1])
    const { tip } = limbs[i]
    const short = Math.hypot(tip.x - spot.point.x, tip.y - spot.point.y)
    assert.ok(short < 0.02, `the shoe stopped ${short} m from the hold beside the other: ${where}`)
    assert.ok(pelvis.distanceTo(hips) < 0.45, `hips swung ${pelvis.distanceTo(hips)} m: ${where}`)
    assert.ok(input.release(true))
    run(110)
    const matched = () => limbs[i].contact && limbs[i].tip.distanceTo(spot.point) < 1e-6
    assert.ok(matched(), `no match: ${where}`)
    assert.ok(limbs[other].tip.equals(planted))
    assert.ok(limbs.every((limb, n) => n === i || limb.contact === held[n]))
    drag(other, onward[0], onward[1])
    assert.ok(matched(), `the matched shoe came off: ${where}`)
    assert.ok(input.release(true))
    run(110)
    assert.ok(game.supports[other].touch && limbs[i].contact && !game.falls, where)
  }
})

test('a crossed foot holds while the back foot steps through low, and both stay on', () => {
  const wall = copperRift()
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  game.reset(false, 'lower-left')
  const input = new Steering(game)
  for (let k = 0; k < 120; k++) game.tick()
  const { limbs } = game.pose
  for (const [i, dx, dy] of [
    [2, 0.2, 0.02],
    [3, 0.24, 0.03],
  ] as const) {
    const { tip } = limbs[i]
    const from = tip.clone(),
      other = limbs[5 - i].tip.clone()
    input.select(i)
    let peak = -Infinity
    for (let k = 0; k < 400; k++) {
      if (k < 160) {
        const t = Math.min(1, k / 110)
        input.point(
          wall.contact(from.x + (other.x + dx - from.x) * t, from.y + (other.y + dy - from.y) * t, true),
        )
      } else if (k === 160) assert.ok(input.release(true))
      game.tick()
      peak = Math.max(peak, tip.y - other.y)
      assert.ok(limbs[5 - i].contact, `the standing foot slipped on tick ${k} of foot ${i}`)
    }
    assert.ok(limbs[i].contact && tip.x > other.x + 0.15 && !game.falls)
    assert.ok(peak < 0.15, `foot ${i} rose ${peak} m above the other shoe`)
  }
})

test('holding a sideways key crosses the leg only as the hips turn, without a jump, and lands once', () => {
  for (const wall of [rock, pillar]) {
    for (const i of [2, 3] as const) {
      const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
      game.reset(false, 'upper-right')
      const input = new Steering(game)
      for (let k = 0; k < 120; k++) game.tick()
      const { pelvis, limbs } = game.pose
      const { bend, tip, root } = limbs[i]
      const previous = bend.clone()
      const side = i === 3 ? 1 : -1
      input.select(i)
      for (let k = 0; k < 280; k++) {
        if (k < 80) input.drive(0, 1, step)
        else input.drive(-side, 0, step)
        game.tick()
        const allowed = side * (tip.x - pelvis.x) < 0 ? 0.45 : 0.08
        assert.ok(side * (bend.x - root.x) > -allowed, `thigh crossed hips: ${wall.face} ${i} ${k}`)
        assert.ok(bend.distanceTo(previous) < 0.06, `knee jumped: ${wall.face} ${i} ${k}`)
        previous.copy(bend)
      }
      assert.ok(side * (tip.x - pelvis.x) < 0, 'foot can cross the midline')
      assert.ok(input.release(false))
      for (let k = 0; k < 150; k++) game.tick()
      assert.ok(!game.falls && !game.movements[i] && game.supports[i].touch, `dropped ${wall.face} ${i}`)
    }
  }
})
