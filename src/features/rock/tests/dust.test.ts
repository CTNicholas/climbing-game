import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferAttribute, Vector3 } from 'three'
import { Chalk } from '../chalk'
import { Dust } from '../dust'
import { Climb, Steering } from '../../climbing'
import { Belay } from '../../rope'
import { rock, station } from '../../../../tests/granite'

test('chalk leaves a faint broken trace even on repeated visits, and a restart clears it', () => {
  const layer = new Chalk()
  const point = new Vector3(0.43, 1.62, 0.061)
  const pixels = layer.image.data
  assert.ok(pixels instanceof Uint8Array)
  layer.deposit(point)
  const marked = pixels.filter((n) => n > 0)
  assert.ok(marked.length > 20 && marked.length < 230)
  for (let i = 0; i < 20; i++) layer.deposit(point)
  assert.ok(pixels.every((n) => n <= 10))
  layer.reset()
  assert.ok(pixels.every((n) => n === 0))
})

test('a catch blooms outward, loose dust falls below the touch and an idle wall submits neither', () => {
  const dust = new Dust()
  const at = new Vector3(0.24, 1.43, 0.04)
  const positions = dust.points.geometry.getAttribute('position')
  assert.ok(positions instanceof BufferAttribute)
  const drift = (slip: boolean) => {
    dust.reset()
    const before = positions.version
    dust.update(1 / 60, 0.5)
    assert.equal(positions.version, before)
    assert.equal(dust.points.visible, false)
    dust.release(at, 0.8, slip)
    for (let n = 0; n < 9; n++) dust.update(1 / 60, 0.5)
    const count = dust.points.geometry.drawRange.count
    assert.ok(dust.points.visible && count > 4 && count <= positions.count)
    const particles = dust.points.geometry.getAttribute('particle')
    for (let i = 0; i < count; i++) {
      const size = particles.getY(i)
      assert.ok(size < 0.05)
      assert.ok(particles.getZ(i) <= (size > 0.01 ? 0.05 : 0.16))
    }
    const centre = new Vector3()
    for (let i = 0; i < count; i++) centre.add(new Vector3().fromBufferAttribute(positions, i))
    centre.multiplyScalar(1 / count).sub(at)
    assert.ok(centre.z > 0 && centre.z < 0.1)
    for (let n = 0; n < 40; n++) dust.update(1 / 60, 0.5)
    assert.equal(dust.points.visible, false)
    return centre.y
  }
  assert.ok(drift(false) > 0.005)
  assert.ok(drift(true) < -0.035)
})

test('only a committed placement gives one cue, with a brush for a one-bar palm and a catch for an edge', () => {
  const events: string[] = []
  const game = new Climb(rock, new Belay(rock.height, station), (name, _, __, i) => {
    if (i === 0) events.push(name)
  })
  const input = new Steering(game)
  const run = () => {
    for (let i = 0; i < 100; i++) game.tick()
  }
  run()
  const hold = game.supports[0].patch!
  const blank = rock.contact(0.198, 1.66, false)
  for (const cancel of [true, false]) {
    input.select(0)
    input.point(blank)
    run()
    assert.deepEqual(events, [])
    if (cancel) input.cancel()
    else assert.ok(input.grip())
    run()
  }
  assert.deepEqual(events, ['slip'])
  input.select(0)
  input.point(hold)
  run()
  assert.ok(input.grip())
  run()
  input.cancel(true)
  run()
  assert.deepEqual(events, ['slip', 'hand'])
  assert.ok(game.pose.limbs[0].tip.equals(blank.point))
  assert.equal(game.moves, 1)
})
