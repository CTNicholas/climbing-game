import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { copperRift, splitPillar } from '../../../../tests/granite'
import { Granite } from '../geology'

const rift = copperRift()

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
  const solid = new MeshBVH(rift.flake, { indirect: true })
  let shelter = 0
  for (let i = 0; i < 36; i++) {
    for (let j = 0; j < 14; j++) {
      ray.origin.set(0.7 + i * 0.02, -0.15, 0.5 + j * 0.025)
      if (rift.height(ray.origin.x, ray.origin.y) >= ray.origin.z) continue
      const hit = rift.ray(ray, 1.5)
      if (!hit || hit.distance <= 0.12) continue
      const roof = solid.raycastFirst(ray, DoubleSide)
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
