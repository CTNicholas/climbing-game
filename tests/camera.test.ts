import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Belay } from '../src/features/rope'
import { CameraRig } from '../src/camera'
import { Climb, step } from '../src/features/climbing'
import { rock, station } from './granite'

function setViewport(width: number, height: number) {
  Object.defineProperty(globalThis, 'innerWidth', { value: width, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'innerHeight', { value: height, configurable: true, writable: true })
}

function setup() {
  setViewport(1280, 800)
  const game = new Climb(rock, new Belay(rock.height, station))
  for (let i = 0; i < 90; i++) game.tick(step)
  const rig = new CameraRig(rock, game.pose)
  rig.update(game.pose, 0)
  return { game, rig }
}

test('pick reaches projected planted contacts', () => {
  const { game, rig } = setup()
  let checked = 0
  for (const limb of game.pose.limbs) {
    const point = limb.tip.clone()
    const projected = rig.project(point, new Vector3())
    if (Math.abs(projected.z) >= 1) continue
    const hit = rig.pick(projected.x, projected.y)
    assert.ok(hit, 'projected planted contact should be pickable')
    if (!hit) continue
    assert.ok(Math.abs(hit.point.x - point.x) < 0.12)
    assert.ok(Math.abs(hit.point.y - point.y) < 0.12)
    checked++
  }
  assert.ok(checked >= 2)
})

test('survey mode and reset keep camera usable', () => {
  const { game, rig } = setup()
  const before = rig.camera.position.clone()
  rig.scoping = true
  rig.update(game.pose, step)
  const scoped = rig.camera.position.clone()
  assert.ok(scoped.distanceTo(before) > 0.01)
  rig.update(game.pose, step)
  const changed = rig.camera.position.clone()
  assert.ok(changed.distanceTo(scoped) > 0.005)
  rig.reset(game.pose)
  rig.update(game.pose, 0)
  assert.equal(rig.scoping, false)
  assert.equal(rig.locked, false)
  assert.equal(rig.firstPerson, false)
  const projected = rig.project(game.pose.pelvis.clone(), new Vector3())
  assert.ok(Number.isFinite(projected.x) && Number.isFinite(projected.y))
  const hit = rig.pick(projected.x, projected.y)
  assert.ok(hit)
})
