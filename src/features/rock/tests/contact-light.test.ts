import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Pose } from '../../../core/rig'
import { ContactLight } from '../contact-light'
import { CrackLight } from '../crack-light'

test('crack light fades up without reuploading a steady mask and clears the moment the cam is gone', () => {
  const glow = new CrackLight()
  const slots = [new Vector3(-0.3, 1, -0.03), new Vector3(-0.29, 1.01, -0.025)]
  glow.update([], 1)
  assert.equal(glow.area.w, 0)
  glow.update(slots, 0.06)
  assert.ok(glow.area.w > 0 && glow.area.w < 0.5)
  const version = glow.map.version
  glow.update(slots, 0.2)
  assert.equal(glow.area.w, 1)
  assert.equal(glow.map.version, version)
  glow.update(slots.slice(1), 0.01)
  assert.ok(glow.map.version > version)
  assert.equal(glow.area.w, 1)
  glow.update([], 0)
  assert.equal(glow.area.w, 0)
})

test('each climber shades the wall at their own fingertips and boots, clearing the other layer on leave', () => {
  const light = new ContactLight()
  const pose = new Pose()
  const other = new Pose()
  pose.limbs[3].tip.set(0.31, 0.27, 0.015)
  other.limbs[3].tip.set(-0.72, 0.4, -0.006)
  const pads = Array.from({ length: 10 }, (_, i) => new Vector3(0.012 * i, 1.5, 0.011))
  const far = pads.map((v) => v.clone().setX(v.x - 1.2))
  light.update(pose, pads)
  assert.equal(light.paired.value, false)
  light.update(pose, pads, { pose: other, pads: far })
  assert.equal(light.paired.value, true)
  assert.equal(light.contactAO.value[3].x, 0.31)
  assert.equal(light.contactAO.value[10].x, -0.72)
  assert.deepEqual(light.fingerPads.value, [...pads, ...far])
  light.update(pose, pads)
  assert.equal(light.paired.value, false)
})
