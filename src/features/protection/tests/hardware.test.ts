import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Pose } from '../../../core/rig'
import { Hardware, type CamSite } from '../hardware'
import { Rack } from '../rack'

const origin = new Vector3()

function finite(v: Vector3) {
  return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)
}

test('rack.setUsed hides selected draws and restores on empty list', () => {
  const rack = new Rack()
  const draws = rack.group.children.filter((n) => n.name.startsWith('Draw '))
  assert.equal(draws.length, 5)
  rack.setUsed([0, 3])
  assert.equal(draws[0].visible, false)
  assert.equal(draws[3].visible, false)
  assert.equal(draws[1].visible, true)
  assert.equal(draws[2].visible, true)
  assert.equal(draws[4].visible, true)
  rack.setUsed([99, -1, 1.2])
  for (const draw of draws) assert.equal(draw.visible, true)
  rack.setUsed([])
  for (const draw of draws) assert.equal(draw.visible, true)
})

test('the carried piece moves with the gripping hand and cannot also hang on the belt', () => {
  const p = new Pose()
  const rack = new Rack(),
    gear = new Hardware()
  const arm = p.limbs[1]
  const draw = rack.group.getObjectByName('Draw 1')!
  const held = gear.group.children[0]
  arm.cam = 0
  arm.contact = false
  for (const y of [0.2, 1.4]) {
    arm.tip.set(0.4, y, 0.1)
    arm.end.set(0.32, y - 0.1, 0.19)
    rack.update(p, 0, 1 / 60)
    gear.update([], 1 / 60, p)
    assert.ok(!draw.visible && held.visible)
    assert.ok(held.position.distanceTo(arm.tip) < 0.085)
    assert.ok(held.position.y > arm.tip.y)
    assert.ok(held.children[3].getWorldPosition(new Vector3()).y < arm.end.y)
  }
  arm.cam = null
  rack.update(p, 0, 1 / 60)
  gear.update([], 1 / 60, p)
  assert.ok(draw.visible && !held.visible)
})

test('the carried carabiner hangs clear of either wrist with the cam stem still in the fingers', () => {
  const p = new Pose()
  const hardware = new Hardware()
  for (const i of [0, 1]) {
    const arm = p.limbs[i]
    const sign = i ? 1 : -1
    arm.cam = i
    arm.end.set(sign * 0.39, 1.2, 0.145)
    arm.tip.set(sign * 0.4, 1.31, 0.055)
    hardware.update([], 1 / 60, p)
    const head = hardware.group.children[i]
    const carabiner = head.children[3].getWorldPosition(new Vector3())
    assert.ok((carabiner.x - arm.end.x) * sign > 0.067)
    assert.ok(carabiner.y < arm.end.y && carabiner.distanceTo(head.position) < 0.24)
    const stem = head.localToWorld(new Vector3(0, -0.072, 0.02))
    assert.ok(stem.distanceTo(arm.tip) < 0.05)
    arm.cam = null
  }
})

test('hardware updates anchors, keeps pooled slots, and stays finite', () => {
  const hardware = new Hardware()
  const slot0 = hardware.group.children[0]
  const slot1 = hardware.group.children[1]
  assert.equal(hardware.group.children.length, 5)
  const a: CamSite = {
    slot: 0,
    point: new Vector3(0, 1.35, -0.032),
    clip: new Vector3(0, 1.18, 0.132),
    clipped: true,
  }
  const b: CamSite = {
    slot: 1,
    point: new Vector3(0.09, 1.62, -0.026),
    clip: new Vector3(0.09, 1.45, 0.165),
    clipped: false,
  }
  hardware.update([a, b], 1 / 60)
  assert.equal(slot0.visible, true)
  assert.equal(slot1.visible, true)
  assert.ok(slot0.position.distanceTo(a.point) < 1e-6)
  assert.ok(slot1.position.distanceTo(b.point) < 1e-6)
  const clipA = slot0.children[3]
  const clipB = slot1.children[3]
  const wa = new Vector3()
  const wb = new Vector3()
  clipA.getWorldPosition(wa)
  clipB.getWorldPosition(wb)
  assert.ok(wa.distanceTo(a.clip) < 1e-6)
  assert.ok(wb.distanceTo(b.clip) < 1e-6)
  const ropeA = clipA.children[2]
  assert.equal(ropeA.visible, true)
  hardware.update([], 1 / 60)
  assert.equal(slot0.visible, false)
  assert.equal(slot1.visible, false)
  const moved: CamSite = {
    slot: 0,
    point: new Vector3(-0.04, 1.9, -0.03),
    clip: new Vector3(-0.04, 1.73, 0.149),
    clipped: true,
  }
  hardware.update([moved], 1 / 60)
  assert.equal(hardware.group.children[0], slot0)
  assert.ok(slot0.position.distanceTo(moved.point) < 1e-6)
  const beforeChildren = slot0.children.length + slot1.children.length
  for (let i = 0; i < 240; i++) {
    const active = i % 3 === 0 ? [moved] : i % 3 === 1 ? [b] : []
    hardware.update(active, 1 / 120)
    hardware.group.traverse((n) => {
      assert.ok(Number.isFinite(n.position.x + n.position.y + n.position.z))
      assert.ok(Number.isFinite(n.quaternion.x + n.quaternion.y + n.quaternion.z + n.quaternion.w))
      assert.ok(Number.isFinite(n.scale.x + n.scale.y + n.scale.z))
      if (n.visible) {
        n.getWorldPosition(origin)
        assert.ok(finite(origin))
      }
    })
  }
  const afterChildren = slot0.children.length + slot1.children.length
  assert.equal(afterChildren, beforeChildren)
})
