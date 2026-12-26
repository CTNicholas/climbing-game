import assert from 'node:assert/strict'
import test from 'node:test'
import { Line3, Vector3 } from 'three'
import { copperRift, rock, splitPillar, stationFor } from '../../../../tests/granite'
import { side, type Chain, type Limb } from '../../../core/rig'
import { Belay } from '../../rope'
import { lower, upper } from '../anatomy'
import { Climb } from '../climb'
import { Steering } from '../steering'

const rift = copperRift()

function sweep(wall: typeof rock, i: Limb, rise: number, check: (game: Climb, limb: Chain) => void) {
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  const steer = new Steering(game)
  for (let k = 0; k < 110; k++) game.tick()
  const { pelvis, limbs } = game.pose
  const { x, y } = pelvis
  const planted = limbs.map((c) => c.tip.clone())
  const limb = limbs[i]
  const last = limb.bend.clone()
  let crossed = false
  steer.select(i)
  for (const offset of [0.87, -0.72, 0.66]) {
    steer.point(wall.contact(x + side(i) * offset, y + rise, i >= 2))
    for (let k = 0; k < 133; k++) {
      game.tick()
      check(game, limb)
      crossed ||= side(i) * (limb.tip.x - pelvis.x) < -0.12
      assert.ok(limb.bend.distanceTo(last) < 0.075, `joint jumped on limb ${i}`)
      last.copy(limb.bend)
      assert.ok(Math.abs(limb.root.distanceTo(limb.bend) - upper[i]) < 1e-6)
      assert.ok(Math.abs(limb.end.distanceTo(limb.bend) - lower[i]) < 1e-6)
      assert.ok(limb.bend.z > wall.height(limb.bend.x, limb.bend.y) + 0.05)
      assert.ok(limbs.every((c, j) => i === j || (c.contact && c.tip.equals(planted[j]))))
    }
  }
  assert.ok(crossed, `limb ${i} must still be able to cross the midline`)
  assert.equal(game.falls, 0)
}

test('a low crossover turns the shoulder and keeps the upper arm outside the ribs', () => {
  const centre = new Vector3()
  const at = new Vector3()
  for (const i of [0, 1] as const) {
    for (const rise of [-0.08, 0.15, 0.37, 0.55]) {
      sweep(rift, i, rise, ({ pose }, { root, bend }) => {
        const spine = new Line3(pose.pelvis, pose.chest)
        for (const t of [0.5, 0.75, 1]) {
          at.lerpVectors(root, bend, t)
          const gap = spine.closestPointToPoint(at, true, centre).distanceTo(at)
          assert.ok(gap > 0.135, `arm ${i} passed within ${gap} m of the spine`)
        }
      })
    }
  }
})

test('a high reach passes around the palm and wrist that are still holding the rock', () => {
  const at = new Vector3()
  const closest = new Vector3()
  for (const i of [0, 1] as const) {
    for (const height of [0.78, 0.97, 1.32]) {
      sweep(rift, i, height, ({ pose }, arm) => {
        const other = pose.limbs[1 - i]
        const hand = new Line3(other.end, other.tip)
        assert.ok(arm.end.distanceTo(other.end) > 0.065, `wrists collided at ${height}`)
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          at.lerpVectors(arm.end, arm.tip, t)
          const gap = hand.closestPointToPoint(at, true, closest).distanceTo(at)
          assert.ok(gap > 0.041, `palms ${gap} m apart on reach ${i} at ${height}`)
        }
      })
    }
  }
})

test('a reaching forearm clears the supporting arm on both sides of an overhead crossover', () => {
  const at = new Vector3()
  const closest = new Vector3()
  for (const wall of [rift, splitPillar(), rock]) {
    for (const height of [0.97, 1.32]) {
      sweep(wall, 1, height, ({ pose }, arm) => {
        const fixed = pose.limbs[0]
        for (const joint of [fixed.root, fixed.end]) {
          const segment = new Line3(fixed.bend, joint)
          for (let n = 0; n <= 8; n++) {
            at.lerpVectors(arm.bend, arm.end, n / 8)
            const gap = segment.closestPointToPoint(at, true, closest).distanceTo(at)
            assert.ok(gap > 0.06, `${wall.face} at ${height}: arms ${gap} m apart`)
          }
        }
      })
    }
  }
})

test('the hand leaves its crossover arc to follow a reachable grip behind the supporting arm', () => {
  for (const [x, y] of [
    [-0.36, 1.4],
    [-0.33, 1.54],
  ]) {
    const game = new Climb(rock, new Belay(rock.height))
    const steer = new Steering(game)
    const [left, right] = game.pose.limbs
    const held = left.tip.clone()
    const target = rock.contact(x, y, false)
    for (let k = 0; k < 120; k++) game.tick()
    steer.select(1)
    steer.point(target)
    for (let k = 0; k < 230; k++) game.tick()
    assert.ok(right.tip.distanceTo(target.point) < 0.04, `stuck short of ${x}, ${y}`)
    assert.ok(!right.contact && left.contact && left.tip.equals(held))
    assert.ok(steer.grip(true))
    for (let k = 0; k < 120; k++) game.tick()
    assert.ok(right.contact && right.tip.equals(target.point))
    assert.ok(left.contact && left.tip.equals(held))
  }
})

test('reversing a reach over the projecting fin never folds the fingers back against the forearm', () => {
  const forearm = new Vector3()
  const palm = new Vector3()
  for (const i of [0, 1] as const) {
    sweep(rift, i, 0.78, (_, { bend, end, tip }) => {
      const turn = forearm.subVectors(end, bend).angleTo(palm.subVectors(tip, end))
      assert.ok(turn < (75 * Math.PI) / 180, `wrist ${i} bent ${turn} radians`)
    })
  }
})

test('a high, wide stem leaves a bend at the ankle even at full extension', () => {
  const pillar = splitPillar()
  const shin = new Vector3()
  const foot = new Vector3()
  for (const i of [2, 3] as const) {
    for (const height of [-0.18, 0.14]) {
      sweep(pillar, i, height, (_, { tip, end, bend }) => {
        const ankle = shin.subVectors(end, bend).angleTo(foot.subVectors(tip, end))
        assert.ok(ankle > 0.25, `foot ${i} pointed straight down the shin: ${ankle} radians`)
      })
    }
  }
})

test('a step across and back turns with the pelvis instead of folding the knee behind the hip', () => {
  const thigh = new Vector3()
  const shin = new Vector3()
  const shoe = new Vector3()
  const back = new Vector3()
  for (const i of [2, 3] as const) {
    for (const height of [-0.5, -0.18]) {
      sweep(rock, i, height, ({ pose }, { root, bend, end, tip }) => {
        thigh.subVectors(bend, root)
        const behind = thigh.dot(back.set(0, 0, 1).applyQuaternion(pose.pelvisQ))
        assert.ok(behind < 0.24, `knee ${i} swung ${behind} m behind the hip`)
        shin.subVectors(end, bend).normalize()
        if (thigh.angleTo(shin) < 0.9) return
        const tracking = thigh.projectOnPlane(shin).normalize().dot(shoe.subVectors(tip, end).normalize())
        assert.ok(tracking > -0.1, `knee ${i} twisted away from the shoe: ${tracking}`)
      })
    }
  }
})

test('a fast high step keeps the shoe turned with the bent leg as it clears the fin', () => {
  const thigh = new Vector3()
  const shin = new Vector3()
  const foot = new Vector3()
  for (const wall of [rift, splitPillar(), rock]) {
    sweep(wall, 3, 0.14, (_, { root, bend, end, tip }) => {
      thigh.subVectors(bend, root)
      shin.subVectors(end, bend).normalize()
      if (thigh.angleTo(shin) < 0.9) return
      const tracking = thigh.projectOnPlane(shin).normalize().dot(foot.subVectors(tip, end).normalize())
      assert.ok(tracking > -0.12, `${wall.face}: high shoe twisted away from the knee: ${tracking}`)
    })
  }
})
