import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { copperRift, needleGate, sundial } from '../../../../tests/granite'
import { Granite } from '../geology'

test('invalid hard pitch bakes are identified by name, never replaced with another wall', () => {
  assert.throws(() => new Granite(new Uint8Array(384 ** 2), new Uint8Array(64), 'sundial'), /Sundial Arête/)
  assert.throws(() => new Granite(new Uint8Array(384 ** 2), new Uint8Array(64), 'needle'), /Needle Gate/)
})

function edges(wall: Granite, left: number, right: number, bottom = 0.16, top = 4.55) {
  let green = 0
  let usable = 0
  let samples = 0
  for (let x = left; x < right; x += 0.019) {
    for (let y = bottom; y < top; y += 0.017) {
      const { purchase } = wall.contact(x, y, false)
      if (purchase >= 0.81) green++
      if (purchase >= 0.44) usable++
      samples++
    }
  }
  return { green: green / samples, usable: usable / samples }
}

test('both lines have fewer good and medium handholds than Copper, with a distinct thin band at the Gate', () => {
  const copper = copperRift()
  const arete = sundial()
  const gate = needleGate()
  for (const [left, right] of [
    [-1.52, -0.66],
    [-0.36, 0.72],
  ]) {
    const easy = edges(copper, left, right)
    for (const wall of [arete, gate]) {
      const hard = edges(wall, left, right)
      const where = `${wall.face} at ${left}: ${JSON.stringify({ easy, hard })}`
      assert.ok(hard.green < easy.green * 0.75 && hard.usable < easy.usable * 0.8, where)
      assert.ok(hard.green > 0.015 && hard.usable > 0.05, where)
    }
  }
  const approach = edges(gate, -0.22, 0.65, 1.55, 2.72)
  const crux = edges(gate, -0.22, 0.65, 2.78, 3.34)
  const exit = edges(gate, -0.22, 0.65, 3.39, 4.54)
  assert.ok(
    crux.usable < 0.5 * Math.min(approach.usable, exit.usable),
    JSON.stringify({ approach, crux, exit }),
  )
})

test('the two new pitches have different rock on both lines and real undercuts', () => {
  const a = sundial()
  const b = needleGate()
  for (const left of [-1.48, -0.24]) {
    let changes = 0
    for (let i = 0; i < 140; i++) {
      const x = left + ((i * 31) % 72) / 100
      const y = 0.03 * i
      if (Math.abs(a.height(x, y) - b.height(x, y)) > 0.026) changes++
    }
    assert.ok(changes > 38, `only ${changes} different samples on line ${left}`)
  }
  for (const wall of [a, b]) {
    let underside = 0
    const volumes = new MeshBVH(wall.flake, { indirect: true })
    for (let x = 0.78; x < 1.73; x += 0.036) {
      for (let z = 0.5; z < 0.88; z += 0.036) {
        const ray = new Ray(new Vector3(x, 0.88, z), new Vector3(0, 1, 0))
        const hit = volumes.raycastFirst(ray, DoubleSide, 0.1, 2.4)
        if (hit?.face && hit.face.normal.y < -0.25 && wall.ray(ray)?.distance === hit.distance) underside++
      }
    }
    assert.ok(underside > 24, `${wall.face}: ${underside} underside hits from below`)
  }
})

test('Needle Gate is recessed into the mountain, with no thin fin in front of the west face', () => {
  const wall = needleGate()
  let substantial = 0
  for (let y = 0.9; y <= 3.2; y += 0.05) {
    const back = wall.height(0.12, y)
    const west = wall.height(-0.91, y)
    for (let x = -0.75; x <= -0.27; x += 0.01) {
      assert.ok(wall.height(x, y) - west < 0.2, `projecting fin at ${x}, ${y}`)
    }
    const section = [-1.64, -1.29, -0.9, -0.62, 1.22, 1.51, 1.77]
    if (section.every((x) => wall.height(x, y) > back + 0.42)) substantial++
  }
  assert.ok(substantial >= 32, `only ${substantial} sections recessed between solid banks`)
})

test('Needle Gate encloses the right line in a chimney that opens above the crux', () => {
  const opposes = (wall: Granite, y: number, z: number) =>
    [-1, 1].every((side) => {
      const ray = new Ray(new Vector3(0.17, y, z), new Vector3(side, 0, 0))
      const hit = wall.ray(ray, 0.81)
      if (!hit || hit.distance <= 0.48) return false
      if (hit.face) return hit.face.normal.x * side < -0.68
      ray.origin.z += 0.02
      const outer = wall.ray(ray, 0.84)
      ray.origin.z -= 0.04
      const inner = wall.ray(ray, 0.84)
      return inner && outer && Math.abs(outer.distance - inner.distance) < 0.042
    })
  const gate = needleGate()
  let enclosed = 0
  for (let y = 1.14; y < 3.05; y += 0.05) {
    if ([0.36, 0.43, 0.59].every((z) => opposes(gate, y, z))) enclosed++
  }
  assert.ok(enclosed > 27, `only ${enclosed} opposing wall sections along the climb`)
  assert.ok(!opposes(gate, 3.96, 0.43))
  assert.ok(!opposes(sundial(), 1.8, 0.43))
})
