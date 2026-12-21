import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { rock, splitPillar } from '../../../../tests/granite'
import { Granite } from '../geology'

const pillar = splitPillar()

test('Split Pillar has a deep return and bends through the climbing line itself', () => {
  let returns = 0,
    breaks = 0,
    changed = 0
  for (let row = 0; row < 80; row++) {
    const y = 0.05 * row
    const cross = Array.from({ length: 116 }, (_, i) => pillar.height(i * 0.02 - 0.6, y))
    const reach = cross.slice(0, 63)
    if (Math.max(...cross) - Math.min(...cross) > 0.64) returns++
    if (Math.max(...reach) - Math.min(...reach) > 0.21) breaks++
    if (Math.abs(pillar.height(0.25, y) - rock.height(0.25, y)) > 0.08) changed++
  }
  assert.ok(returns >= 35 && breaks >= 42 && changed >= 32, JSON.stringify({ returns, breaks, changed }))
})

test('there is open air beneath the overlapping blade and a real underside above it', () => {
  const up = new Ray(new Vector3(1.31, 0.03, 0.7), new Vector3(0, 1, 0))
  assert.ok(pillar.height(up.origin.x, up.origin.y) < 0.6)
  const roof = pillar.ray(up, 1.25)
  assert.ok(roof && roof.distance > 0.2)
  const visible = new MeshBVH(pillar.flake, { indirect: true }).raycastFirst(up, DoubleSide)
  assert.ok(visible && visible.point.distanceTo(roof.point) < 0.00001)
  assert.ok(visible.face!.normal.y < -0.2)
})

test('wedges are closed volumes with a matching return face along every edge', () => {
  const vertices = pillar.flake.getAttribute('position').count
  const index = pillar.flake.getIndex()!.array
  const open = new Set<number>()
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index[i + j],
        b = index[i + ((j + 1) % 3)]
      if (!open.delete(b * vertices + a)) open.add(a * vertices + b)
    }
  }
  assert.equal(open.size, 0)
})

test('both lines undulate by a few centimetres between half-metre spans, away from the main cleft', () => {
  for (const columns of [
    [-1.21, -0.9],
    [-0.19, 0.094, 0.397, 0.603],
  ]) {
    const bows = []
    for (const x of columns) {
      const surface = (y: number) => {
        let sum = 0
        for (let j = -5; j <= 5; j++) sum += pillar.height(x + j * 0.008, y + j * 0.008)
        return sum / 11
      }
      for (let i = 0; i < 64; i++) {
        const y = 0.2 + i / 16
        bows.push(Math.abs(surface(y) - 0.5 * (surface(y - 0.25) + surface(y + 0.25))))
      }
    }
    const median = bows.sort((a, b) => a - b)[bows.length / 2]
    assert.ok(median > 0.021 && median < 0.05, `median relief on ${columns}: ${median}m`)
  }
})

test('pieces of the face peel away at hand scale, with a back, a gap and a climbable front', () => {
  const skin = new MeshBVH(pillar.flake, { indirect: true })
  const ray = new Ray(new Vector3(), new Vector3(0, 0, -1))
  for (const x0 of [-1.5, -0.28]) {
    for (const y0 of [0, 1.55, 3.1]) {
      let edges = 0
      for (let j = 0; j < 90; j++) {
        for (let i = 0; i < 60; i++) {
          const x = x0 + i * 0.016
          const y = y0 + j * 0.016
          ray.origin.set(x, y, 2)
          const hits = skin.raycast(ray, DoubleSide).sort((a, b) => a.distance - b.distance)
          if (hits.length < 2 || hits[0].face!.normal.z < 0.1 || hits[1].face!.normal.z > -0.05) continue
          const width = hits[1].distance - hits[0].distance
          if (width < 0.003 || width > 0.08) continue
          const fromBack = ray.clone()
          fromBack.origin.copy(hits[1].point)
          const below = pillar.ray(fromBack, 0.12)
          if (!below || below.distance < 0.002) continue
          const contact = pillar.contact(x, y, false)
          if (contact.point.distanceTo(hits[0].point) < 0.00002 && contact.purchase > 0.4) edges++
        }
      }
      assert.ok(edges > 6, `only ${edges} returning lips near ${x0}, ${y0}`)
    }
  }
})

test('the first visible pillar triangle also takes fingers, shoes and gear on both sides of the split', () => {
  const ray = new Ray(new Vector3(), new Vector3(0, 0, -1))
  for (let i = 0; i < 360; i++) {
    const x = -1.74 + ((i * 73) % 359) * 0.0096
    const y = (i * 0.073) % 5
    ray.origin.set(x, y, 3)
    const hit = pillar.ray(ray)
    const point = pillar.contact(x, y, i % 2 === 0).point
    assert.ok(hit && hit.point.distanceTo(point) < 0.00002, `miss at ${x}, ${y}`)
    assert.equal(pillar.ray(ray, hit.distance - 0.01), null)
  }
})

test('a truncated test wall cannot silently substitute the original holds', () => {
  assert.throws(() => new Granite(new Uint8Array(384 ** 2), new Uint8Array(64)), /pillar/i)
})
