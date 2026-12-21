import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, Group, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector3 } from 'three'
import { Pose } from '../../../core/rig'
import { Wardrobe } from '../wardrobe'
import { Loft } from '../wardrobe/loft'

test('a breath moves the front of the knit a few millimetres without inflating the back', () => {
  const kit = new Wardrobe()
  const torso = kit.group.getObjectByName('Fir • stranded wool')
  assert.ok(torso instanceof Mesh)
  const pose = new Pose()
  pose.chest.set(0, 0.425, 0)
  pose.neck.set(0, 0.548, -0.018)
  const axes = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0)]
  const sample = (breath: number) => {
    pose.breath = breath
    kit.update(pose, 0, axes)
    return torso.geometry.getAttribute('position').clone()
  }
  const empty = sample(-1),
    full = sample(1)
  let front = 0,
    back = 0
  for (let i = 0; i < empty.count; i++) {
    const change = Math.abs(empty.getZ(i) - full.getZ(i))
    if (empty.getZ(i) < 0) front = Math.max(front, change)
    if (empty.getZ(i) > 0.055) back = Math.max(back, change)
  }
  assert.ok(front > 0.001 && front < 0.0038 && back < 0.0001, JSON.stringify({ front, back }))
})

test('the two climbers wear distinct wool across the body, sleeves and cuffs without changing the knit', () => {
  const kits = [new Wardrobe(), new Wardrobe(true)]
  const wool = kits.map(({ group }) =>
    group.children.flatMap((m) => {
      if (!(m instanceof Mesh) || !(m.material instanceof MeshPhysicalMaterial) || !m.material.normalMap)
        return []
      const { map, normalMap } = m.material
      assert.ok(map instanceof DataTexture && normalMap instanceof DataTexture)
      return [{ geometry: m.geometry, map, normalMap }]
    }),
  )
  assert.equal(wool[0].length, 3)
  assert.equal(wool[1].length, 3)
  for (const [i, a] of wool[0].entries()) {
    const b = wool[1][i]
    const green = a.map.image.data
    const red = b.map.image.data
    assert.ok(green && red)
    assert.ok(green[1] > green[0] && red[0] > red[1])
    assert.deepEqual(a.normalMap.image.data, b.normalMap.image.data)
    assert.equal(a.geometry.getAttribute('position').count, b.geometry.getAttribute('position').count)
  }
})

function legacyNormals(loft: Loft) {
  const { points, stride, size, n } = loft
  const normal = new Float32Array(points.count * 3)
  for (let row = 0; row < points.count; row += stride) {
    const before = row % size ? row - stride : row
    const after = (row + stride) % size ? row + stride : row
    for (let j = 0; j < n; j++) {
      const a = row + ((j + n - 1) % n)
      const b = row + ((j + 1) % n)
      const c = before + j
      const d = after + j
      const tx = points.getX(b) - points.getX(a)
      const ty = points.getY(b) - points.getY(a)
      const tz = points.getZ(b) - points.getZ(a)
      const vx = points.getX(d) - points.getX(c)
      const vy = points.getY(d) - points.getY(c)
      const vz = points.getZ(d) - points.getZ(c)
      let nx = ty * vz - tz * vy
      let ny = tz * vx - tx * vz
      let nz = tx * vy - ty * vx
      const len = Math.hypot(nx, ny, nz)
      if (len > 0) {
        const inv = 1 / len
        nx *= inv
        ny *= inv
        nz *= inv
      }
      const k = (row + j) * 3
      normal[k] = nx
      normal[k + 1] = ny
      normal[k + 2] = nz
    }
    const seam = (row + n) * 3
    const start = row * 3
    normal[seam] = normal[start]
    normal[seam + 1] = normal[start + 1]
    normal[seam + 2] = normal[start + 2]
  }
  return normal
}

test('loft.finish preserves legacy seam normal directions on bent paired copies', () => {
  const group = new Group()
  const loft = new Loft(
    group,
    'normal test',
    new MeshStandardMaterial(),
    12,
    [
      [0, 0.1, 0.08],
      [0.3, 0.12, 0.09],
      [0.62, 0.11, 0.075],
    ],
    0.08,
    [],
    2,
  )

  for (let copy = 0; copy < 2; copy++) {
    for (let row = 0; row < loft.rows.length; row++) {
      const [v, width, depth] = loft.rows[row]
      for (let j = 0; j < loft.stride; j++) {
        const id = copy * loft.size + row * loft.stride + j
        const t = j / loft.n
        const radius = 0.8 + 0.08 * Math.sin(13 * v + copy)
        const x = loft.cos[j] * width * radius + 0.01 * copy
        const y = v + 0.015 * Math.sin(t * Math.PI * 2 + v * 9 + copy * 0.7)
        const z = loft.sin[j] * depth * (1.1 - 0.07 * copy) + 0.02 * Math.cos(v * 7 - t * Math.PI * 3)
        loft.points.setXYZ(id, x, y, z)
      }
    }
  }

  const expected = legacyNormals(loft)
  loft.finish(new Vector3())
  const mesh = group.children[0]
  assert.ok(mesh instanceof Mesh)
  const normalAttribute = mesh.geometry.getAttribute('normal')
  const actual = normalAttribute.array as Float32Array

  for (let i = 0; i < expected.length; i++) {
    assert.ok(Math.abs(actual[i] - expected[i]) < 1e-6)
  }
})
