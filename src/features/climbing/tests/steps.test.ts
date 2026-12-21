import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rock, splitPillar, stationFor } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { lower, upper } from '../anatomy'
import { Climb, step } from '../climb'
import { Steering } from '../steering'

test('holding up opens either knee away from the torso through the high step and landing', () => {
  const pillar = splitPillar()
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
  for (const wall of [rock, splitPillar()]) {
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
      assert.ok(travel < 1, `hips turned ${travel} radians: ${where}`)
      assert.ok(game.supports[i].touch && game.moving === null && !game.falls, `miss: ${where}`)
      assert.ok(anchors.every((at, j) => i === j || (limbs[j].contact && limbs[j].tip.equals(at))))
    }
  }
})

test('holding a sideways key stops short of twisting the thigh over the planted leg and releases once', () => {
  for (const wall of [rock, splitPillar()]) {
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
        assert.ok(side * (bend.x - root.x) > -0.08, `thigh crossed hips: ${wall.face} ${i} ${k}`)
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
