import assert from 'node:assert/strict'
import test from 'node:test'
import { Line3, Vector3 } from 'three'
import { rock, station } from '../../../../tests/granite'
import { Belay } from '../../rope'
import { lower, upper } from '../anatomy'
import { Climb } from '../climb'
import { Steering } from '../steering'

test('elbows track below the wrist through a lateral reach and back without folding up against the wall', () => {
  for (const [i, y] of [
    [1, 1.5],
    [1, 1.6],
    [0, 1.5],
    [0, 1.56],
  ] as const) {
    const climb = new Climb(rock, new Belay(rock.height, station))
    const input = new Steering(climb)
    const arm = climb.pose.limbs[i]
    const chord = new Line3(arm.root, arm.end)
    const centre = new Vector3()
    const last = new Vector3()
    const side = i ? 1 : -1
    const outside = i ? 0.69 : -0.45
    for (let k = 0; k < 120; k++) climb.tick()
    input.select(i)
    input.point(rock.contact(outside, y, false))
    for (let k = 0; k < 105; k++) climb.tick()
    last.copy(arm.bend)
    let crossed = false
    for (let k = 0; k <= 380; k++) {
      const x = outside - side * 0.005 * Math.min(k, 380 - k)
      input.point(rock.contact(x, y, false))
      climb.tick()
      const { root, bend, end, tip } = arm
      const at = `arm ${i}, target (${x}, ${y})`
      if (side * (tip.x - root.x) < -0.26) crossed = true
      chord.closestPointToPoint(bend, true, centre)
      if (centre.distanceTo(bend) > 0.08) {
        assert.ok(bend.y < centre.y, `elbow folded upward: ${at}`)
        assert.ok(side * (bend.x - centre.x) < 0.17, `elbow flared outward: ${at}`)
      }
      assert.ok(end.y - bend.y > 0.1, `wrist level with elbow: ${at}`)
      assert.ok(last.distanceTo(bend) < 0.028, `elbow popped: ${at}`)
      assert.ok(bend.z > rock.height(bend.x, bend.y) + 0.055, `elbow in rock: ${at}`)
      assert.ok(bend.distanceTo(climb.pose.head) > 0.19, `elbow against head: ${at}`)
      assert.ok(Math.abs(root.distanceTo(bend) - upper[i]) < 1e-6)
      assert.ok(Math.abs(end.distanceTo(bend) - lower[i]) < 1e-6)
      last.copy(bend)
    }
    assert.ok(crossed && Math.abs(arm.tip.x - outside) < 0.04)
    assert.equal(climb.falls, 0)
  }
})
