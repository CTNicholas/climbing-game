import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { copperRift, splitPillar } from '../../../../tests/granite'
import { facets } from '../facets'
import { Granite } from '../geology'

const rift = copperRift()
const blocks = new MeshBVH(rift.flake, { indirect: true })

test('a damaged Copper Rift bake names the missing face instead of loading the original', () => {
  assert.throws(() => new Granite(new Uint8Array(384 ** 2), new Uint8Array(64), 'rift'), /Copper Rift/i)
})

test('the folded shoulders continue into the outer rock seen in survey and side views', () => {
  for (const side of [-1, 1]) {
    let corners = 0
    for (let j = 0; j < 100; j++) {
      const y = -0.25 + 0.05 * j
      for (let i = 0; i < 12; i++) {
        const x = side * (2.7 + 0.175 * i)
        const chord = (rift.height(x - 0.22, y) + rift.height(x + 0.22, y)) / 2
        if (Math.abs(chord - rift.height(x, y)) > 0.055) corners++
      }
    }
    assert.ok(corners > 85, `side ${side} flattens outside the climb: ${corners} corners`)
  }
})

test('Copper Rift has its own relief on both climbing lines and a fin that leans out to the right', () => {
  assert.equal(rift.face, 'rift')
  const original = splitPillar()
  for (const left of [-1.51, -0.3]) {
    let changed = 0
    for (let j = 0; j < 80; j++) {
      const y = 0.25 + j / 20
      const x = left + ((j * 31) % 77) / 100
      if (Math.abs(rift.height(x, y) - original.height(x, y)) > 0.055) changed++
    }
    assert.ok(changed > 36, `only ${changed} different depths on the line starting at ${left}`)
  }
  const crest = (y: number) => {
    const edges = []
    for (let j = 0; j < 20; j++) {
      for (let i = 44; i < 185; i++) {
        if (rift.height(i / 100, y + j / 32) < 0.48) continue
        edges.push(i / 100)
        break
      }
    }
    assert.ok(edges.length > 15)
    return edges.sort((a, b) => a - b)[Math.floor(edges.length / 2)]
  }
  assert.ok(crest(3.35) - crest(0.84) > 0.24)
})

test('the fin has a sheltered underside over open air and every slab is closed', () => {
  const ray = new Ray(new Vector3(), new Vector3(0, 1, 0))
  let shelter = 0
  for (let i = 0; i < 36; i++) {
    for (let j = 0; j < 14; j++) {
      ray.origin.set(0.7 + i * 0.02, -0.15, 0.5 + j * 0.025)
      if (rift.height(ray.origin.x, ray.origin.y) >= ray.origin.z) continue
      const hit = rift.ray(ray, 1.5)
      if (!hit || hit.distance <= 0.12) continue
      const roof = blocks.raycastFirst(ray, DoubleSide)
      if (roof?.face && roof.face.normal.y < -0.25 && roof.point.distanceTo(hit.point) < 0.00002) shelter++
    }
  }
  assert.ok(shelter > 55, `only ${shelter} upward rays hit the roof`)
  const count = rift.flake.getAttribute('position').count
  const index = rift.flake.getIndex()!.array
  const positions = rift.flake.getAttribute('position')
  const boundary = new Set<number>()
  const edge = new Vector3()
  const across = new Vector3()
  const origin = new Vector3()
  for (let i = 0; i < index.length; i++) {
    const a = index[i]
    const b = index[i % 3 === 2 ? i - 2 : i + 1]
    if (i % 3 === 0) {
      origin.fromBufferAttribute(positions, a)
      edge.fromBufferAttribute(positions, b).sub(origin)
      across.fromBufferAttribute(positions, index[i + 2]).sub(origin)
      assert.ok(edge.cross(across).lengthSq() > 0, `collapsed triangle at ${origin.toArray()}`)
    }
    if (!boundary.delete(b * count + a)) boundary.add(a * count + b)
  }
  assert.equal(boundary.size, 0)
})

test('the three short runs of broken rock expose solid sides separated by intact granite', () => {
  const ray = new Ray()
  for (const [x, y, lean, rows] of [
    [-0.31, 0.85, 0.153, 80],
    [0.02, 2.18, -0.027, 69],
    [0.57, 3.45, -0.48, 52],
  ]) {
    let sides = 0
    let slots = 0
    for (let j = 0; j < rows; j++) {
      const v = y + j / 100
      let side = false
      let slot = false
      for (let i = -15; i <= 15; i++) {
        const u = x + (j * lean) / 100 + i * 0.005
        const z = rift.height(u, v)
        if (Math.min(rift.height(u - 0.04, v), rift.height(u + 0.04, v)) > z + 0.023) slot = true
        if (side) continue
        ray.origin.set(u, v, z + 0.018)
        for (const sign of [-1, 1]) {
          ray.direction.set(sign, 0, 0)
          const hit = rift.ray(ray, 0.075)
          if (!hit) continue
          const slab = blocks.raycastFirst(ray, DoubleSide, 0.001, 0.075)
          if (slab?.face && Math.abs(slab.face.normal.x) > 0.66 && slab.point.distanceTo(hit.point) < 0.00002)
            side = true
        }
      }
      if (side) sides++
      if (slot) slots++
    }
    assert.ok(sides > rows * 0.28, `only ${sides} cm of projecting slab sides at ${y}`)
    assert.ok(slots < rows * 0.54, `a narrow groove runs for ${slots} of ${rows} cm at ${y}`)
  }
})

test('the dark mineral knobs stand proud of the slab and their upper edges carry the fingers', () => {
  for (const [x, top] of [
    [-0.63, 4.031],
    [0.158, 3.04],
    [0.31, 2.145],
  ]) {
    const lip = rift.contact(x, top, false)
    assert.ok(lip.purchase >= 0.81, `${x}, ${top}: ${lip.grip} ${lip.purchase}`)
    assert.ok(rift.height(x, top - 0.02) - rift.height(x, top + 0.02) > 0.018)
  }
})

test('both lines have worn fingertip bevels with distinct light on the lip and the face below', () => {
  const solid = rift.flake
  const surface = facets(solid)
  const contact = solid.getIndex()!.array
  const drawn = surface.getIndex()!.array
  const stone = solid.getAttribute('stone')
  const position = solid.getAttribute('position')
  const normal = surface.getAttribute('normal')
  const first = new Int32Array(position.count).fill(-1)
  const split = [new Set<number>(), new Set<number>()]
  const worn = [0, 0]
  const p = new Vector3(),
    q = new Vector3()
  for (let k = 0; k < contact.length; k++) {
    const i = contact[k]
    if (stone.getX(i) < 1.02 || stone.getY(i) < 0) continue
    p.fromBufferAttribute(position, i)
    if (p.x > 0.78 || p.y < 0.1 || p.y > 4.6 || p.z < rift.height(p.x, p.y) - 0.002) continue
    const line = p.x < -0.55 ? 0 : 1
    const j = contact[k % 3 === 2 ? k - 2 : k + 1]
    if (i < j && stone.getX(j) > 1.02) {
      const width = p.distanceTo(q.fromBufferAttribute(position, j))
      if (width > 0.0005 && width < 0.0013) worn[line]++
    }
    if (first[i] < 0) first[i] = drawn[k]
    if (p.fromBufferAttribute(normal, first[i]).dot(q.fromBufferAttribute(normal, drawn[k])) < 0.85)
      split[line].add(i)
  }
  for (const line of [0, 1]) {
    assert.ok(worn[line] > 245, `only ${worn[line]} narrow bevels on line ${line}`)
    assert.ok(split[line].size > 225, `only ${split[line].size} crisply lit edges on line ${line}`)
  }
})

test('visible rift triangles give fingers and shoes the same depth, with edges and blank stone at each height', () => {
  const ray = new Ray(new Vector3(), new Vector3(0, 0, -1))
  for (const x0 of [-1.55, -0.31]) {
    for (const y0 of [0.1, 1.55, 3.05]) {
      let good = 0
      let medium = 0
      let blank = 0
      for (let i = 0; i < 360; i++) {
        const x = x0 + ((i * 71) % 359) / 400
        const y = y0 + ((i * 83) % 353) / 242
        const hand = rift.contact(x, y, false)
        ray.origin.set(x, y, 2)
        const hit = rift.ray(ray)
        assert.ok(hit && hit.point.distanceTo(hand.point) < 0.00002, `miss at ${x}, ${y}`)
        assert.ok(hit.point.distanceTo(rift.contact(x, y, true).point) < 0.00002)
        if (hand.purchase >= 0.81) good++
        else if (hand.purchase >= 0.44) medium++
        else if (hand.grip === 'none') blank++
      }
      assert.ok(good > 15 && medium > 15 && blank > 40, JSON.stringify({ x0, y0, good, medium, blank }))
    }
  }
})
