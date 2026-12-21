import assert from 'node:assert/strict'
import test from 'node:test'
import { Pose, limbs, side } from '../src/rig'

test('pose starts with isolated limb chains and defaults', () => {
  const pose = new Pose()
  assert.deepEqual(limbs, [0, 1, 2, 3])
  assert.deepEqual(
    limbs.map((i) => side(i)),
    [-1, 1, -1, 1],
  )
  assert.equal(pose.limbs.length, 4)
  const [a, b, c, d] = pose.limbs
  for (const limb of [a, b, c, d]) {
    assert.equal(limb.contact, true)
    assert.equal(limb.grip, 'none')
    assert.equal(limb.load, 0)
    assert.equal(limb.fatigue, 0)
    assert.equal(limb.hang, 0)
    assert.equal(limb.normal.z, 1)
  }
  assert.notEqual(a, b)
  assert.notEqual(b, c)
  assert.notEqual(c, d)
  assert.notEqual(a.root, b.root)
  assert.notEqual(a.tip, d.tip)
})

test('mutating one limb does not leak into others', () => {
  const pose = new Pose()
  pose.limbs[0].root.set(1, 2, 3)
  pose.limbs[0].tip.set(-1, -2, -3)
  pose.limbs[0].contact = false
  pose.limbs[0].grip = 'jam'
  pose.limbs[0].load = 321
  pose.limbs[0].fatigue = 0.4
  assert.deepEqual(pose.limbs[0].root.toArray(), [1, 2, 3])
  assert.deepEqual(pose.limbs[0].tip.toArray(), [-1, -2, -3])
  for (const i of [1, 2, 3] as const) {
    const limb = pose.limbs[i]
    assert.deepEqual(limb.root.toArray(), [0, 0, 0])
    assert.deepEqual(limb.tip.toArray(), [0, 0, 0])
    assert.equal(limb.contact, true)
    assert.equal(limb.grip, 'none')
    assert.equal(limb.load, 0)
    assert.equal(limb.fatigue, 0)
  }
})
