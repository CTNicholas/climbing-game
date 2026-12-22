import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Mesh, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { rock, splitPillar } from '../../../../tests/granite'
import { Granite } from '../geology'
import { Stone } from '../stone'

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

test('the banks of the cleft turn a sharp corner in a centimetre rather than rounding into the slot', () => {
  const h = pillar.height
  let sharp = 0
  for (let row = 0; row < 80; row++) {
    const y = 0.21 + row / 20
    for (let column = -78; column < -21; column++) {
      const x = column * 0.01
      const top = h(x, y)
      const a = top - h(x - 0.005, y)
      const b = h(x + 0.005, y) - top
      if (Math.max(Math.abs(a), Math.abs(b)) > 0.0175) continue
      if (Math.atan2(a, 0.005) - Math.atan2(b, 0.005) > Math.PI / 6) {
        sharp++
        break
      }
    }
  }
  assert.ok(sharp >= 55, `only ${sharp} of 80 slices turn by 30 degrees across a fingertip`)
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

test('exposed flake rims on both routes turn over a millimetre-scale bevel', () => {
  const positions = pillar.flake.getAttribute('position')
  const normals = pillar.flake.getAttribute('normal')
  const index = pillar.flake.getIndex()!.array
  const a = new Vector3(),
    b = new Vector3()
  const narrow = [0, 0]
  for (let k = 0; k < index.length; k++) {
    const i = index[k],
      j = index[k % 3 === 2 ? k - 2 : k + 1]
    if (i >= j) continue
    a.fromBufferAttribute(positions, i)
    b.fromBufferAttribute(positions, j)
    if (a.y < 0.1 || a.y > 4.6 || a.x > 0.8 || a.distanceTo(b) > 0.002) continue
    if (a.z < pillar.height(a.x, a.y) - 0.002 || b.z < pillar.height(b.x, b.y) - 0.002) continue
    const line = a.x < -0.55 ? 0 : 1
    if (a.fromBufferAttribute(normals, i).dot(b.fromBufferAttribute(normals, j)) < 0.82) narrow[line]++
  }
  assert.ok(
    narrow.every((count) => count > 300),
    `tight rim sections on the two lines: ${narrow}`,
  )
})

function litWedges() {
  const stone = new Stone(pillar, new Promise<never>(() => {}))
  const mesh = stone.group.children.find(
    (part) => part instanceof Mesh && part.geometry.getIndex()?.count === pillar.flake.getIndex()!.count,
  )
  assert.ok(mesh instanceof Mesh)
  return mesh.geometry
}

const wedges = litWedges()

test('light breaks at exposed wedge corners without changing the triangles that take holds', () => {
  const contact = pillar.flake.getIndex()!.array
  const drawn = wedges.getIndex()!.array
  const surface = pillar.flake.getAttribute('position')
  const position = wedges.getAttribute('position')
  const normal = wedges.getAttribute('normal')
  const first = new Int32Array(surface.count).fill(-1)
  const p = new Vector3(),
    q = new Vector3()
  let corners = 0
  for (let k = 0; k < contact.length; k++) {
    const i = contact[k],
      j = drawn[k]
    p.fromBufferAttribute(position, j)
    assert.ok(p.equals(q.fromBufferAttribute(surface, i)))
    if (first[i] < 0) first[i] = j
    if (first[i] === j || p.y < 0 || p.y > 4.6 || p.z < pillar.height(p.x, p.y) - 0.002) continue
    if (p.fromBufferAttribute(normal, first[i]).dot(q.fromBufferAttribute(normal, j)) < 0.65) corners++
  }
  assert.ok(corners > 2000, `only ${corners} exposed corners have distinct lighting on either side`)
  assert.ok(position.count < surface.count * 1.6, 'smooth stone should still share normals')
})

test('the diagonal slope below the second right shelf has no sawtooth lighting', () => {
  const skin = new MeshBVH(wedges, { indirect: true })
  const ray = new Ray(new Vector3(0, 0, 1.32), new Vector3(0, 0, -1))
  for (let y = 1.85; y <= 1.905; y += 0.003) {
    let previous: Vector3 | undefined
    for (let x = -0.08; x < 0; x += 0.001) {
      ray.origin.set(x, y, 1.32)
      const normal = skin.raycastFirst(ray, DoubleSide)?.normal
      assert.ok(normal)
      if (previous) assert.ok(previous.angleTo(normal) < 0.5, `abrupt turn at ${x}, ${y}`)
      previous = normal
    }
  }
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
