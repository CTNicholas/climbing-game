import assert from 'node:assert/strict'
import test from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { Belay } from '../../rope'
import { Climb, step } from '../climb'
import { Steering } from '../steering'
import { rock, station } from '../../../../tests/granite'
import { moves } from '../../../../tools/take.mjs'

test('a quiet climber shifts subtly on fixed holds and breathes slowly with a longer exhale', () => {
  const game = new Climb(rock, new Belay(rock.height, station))
  for (let i = 0; i < 360; i++) game.tick()
  const { pose: p } = game
  const grips = p.limbs.map((c) => c.tip.clone())
  let left = Infinity,
    right = -Infinity,
    low = Infinity,
    high = -Infinity
  let inhales = 0,
    exhaling = 0,
    last = p.airflow,
    breaths = 0
  for (let i = 0; i < 120 * 20; i++) {
    game.tick()
    const shoulder = p.limbs[1].root
    left = Math.min(left, shoulder.x)
    right = Math.max(right, shoulder.x)
    low = Math.min(low, p.chest.y - p.pelvis.y)
    high = Math.max(high, p.chest.y - p.pelvis.y)
    assert.ok(p.breathRate > 10 && p.breathRate < 15)
    if (last <= 0 && p.airflow > 0) breaths++
    if (p.airflow > 0) inhales++
    else exhaling++
    last = p.airflow
    assert.ok(p.limbs.every((c, i) => c.contact && c.tip.equals(grips[i])))
  }
  assert.ok(
    breaths >= 3 && breaths <= 5 && exhaling > inhales,
    JSON.stringify({ breaths, inhales, exhaling }),
  )
  assert.ok(right - left > 0.004 && right - left < 0.021, `shoulder travel ${right - left}`)
  assert.ok(high - low < 0.0045, `torso bob ${high - low}`)
  assert.equal(game.moves + game.falls, 0)
})

test('rapid target changes and high steps turn a connected head without snapping or twisting past the collar', () => {
  const game = new Climb(rock, new Belay(rock.height, station))
  const input = new Steering(game)
  const p = game.pose
  const previous = new Quaternion()
  const neck = new Vector3(),
    up = new Vector3()
  let fastest = 0,
    bend = 0,
    stretch = 0,
    tilt = 0
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      previous.copy(p.headQ)
      game.tick()
      fastest = Math.max(fastest, previous.angleTo(p.headQ) / step)
      bend = Math.max(bend, p.headQ.angleTo(p.chestQ))
      up.set(0, 1, 0).applyQuaternion(p.chestQ)
      neck.set(0, -0.047, 0.012).applyQuaternion(p.headQ).add(p.head).sub(p.neck).addScaledVector(up, 0.07)
      stretch = Math.max(stretch, Math.abs(neck.length() - 0.148))
      tilt = Math.max(tilt, neck.angleTo(up))
      assert.ok(p.head.z >= rock.height(p.head.x, p.head.y) + 0.15)
    }
  }
  run(120)
  const start = p.headQ.clone()
  input.select(0)
  input.point(rock.contact(-0.54, 1.41, false))
  run(1)
  assert.ok(start.angleTo(p.headQ) < 0.006, 'head snapped to the cursor')
  run(85)
  assert.ok(start.angleTo(p.headQ) > 0.32, 'head ignored the hand')
  input.point(rock.contact(1.19, 0.47, false))
  run(26)
  input.cancel()
  run(120)
  for (const route of [
    [
      [0, -0.53, 1.41],
      [1, -0.4, 1.395],
      [3, 0.56, 0.87],
    ] as const,
    moves,
  ]) {
    game.reset()
    input.reset()
    run(100)
    for (const [i, x, y] of route) {
      input.select(i)
      input.point(rock.contact(x, y, i >= 2))
      run(90)
      assert.ok(input.grip())
      run(115)
    }
    game.letGo()
    run(180)
  }
  const report = JSON.stringify({ fastest, bend, stretch, tilt })
  assert.ok(fastest < 2.4, report)
  assert.ok(bend < 1.14 && tilt < 0.36, report)
  assert.ok(stretch < 0.001, report)
})
