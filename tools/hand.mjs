// Optional, offline. The game only reads the three local finished assets.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { Document, NodeIO } from '@gltf-transform/core'
import { MeshoptSimplifier } from 'meshoptimizer'
import { Vector3 } from 'three'
import { nailUV, skin, uv } from './skin.mjs'

const cache = '.work/palms'
await Promise.all([
  mkdir(cache, { recursive: true }),
  mkdir('public/hand', { recursive: true }),
  MeshoptSimplifier.ready,
])
async function original(name, url) {
  const path = `${cache}/${name}`
  try {
    return await readFile(path)
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
  const response = await fetch(url, {
    headers: { 'User-Agent': 'AboveTheMerced/0.1 (offline material bake)' },
  })
  if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  await writeFile(path, data)
  return data
}
const io = new NodeIO()
const glb = await original(
  'sculpt.glb',
  'https://willitblender.dev/api/public/download/1fda09d0-bcdd-4696-a555-aff3022443ea',
)
const src = (await io.readBinary(glb)).getRoot()
const meshes = src.listMeshes(),
  joints = src.listSkins()[0].listJoints()
if (joints.length !== 37 || meshes.length !== 6) throw Error('Unexpected source rig')

// One island in the original UVs folds back on itself, putting the outside
// of the thumb on top of the index web. Cut that strip into empty atlas space
// before decimation so no triangle interpolates across the new seam.
function unwrapThumb(p) {
  const tex = p.getAttribute('TEXCOORD_0'),
    pos = p.getAttribute('POSITION').getArray()
  const coords = tex.getArray(),
    indices = p.getIndices().getArray(),
    copy = new Map()
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      u = coords[2 * a],
      v = coords[2 * a + 1]
    if (u < 8.1 || u > 9.51 || v < -4.19 || v > -1.05) continue
    if (pos[3 * a] + pos[3 * indices[i + 1]] + pos[3 * indices[i + 2]] > -0.16) continue
    for (let j = i; j < i + 3; j++) {
      const k = indices[j]
      if (!copy.has(k)) copy.set(k, tex.getCount() + copy.size)
      indices[j] = copy.get(k)
    }
  }
  for (const key of p.listSemantics()) {
    const attr = p.getAttribute(key),
      arr = attr.getArray(),
      n = attr.getElementSize()
    const expanded = new arr.constructor(arr.length + n * copy.size)
    expanded.set(arr)
    for (const [from, to] of copy) {
      if (attr === tex) {
        expanded[2 * to] = 0.29 + (coords[2 * from + 1] + 4.19) * 0.97
        expanded[2 * to + 1] = -10.87 + (9.51 - coords[2 * from]) * 0.76
      } else expanded.set(arr.subarray(n * from, n * (from + 1)), n * to)
    }
    attr.setArray(expanded)
  }
}
unwrapThumb(meshes[0].listPrimitives()[0])

// The extensor ridges stand out on a loaded hand. Keep these in geometry
// (including the change in slope) so they respond to the moving light.
const bell = (x) => Math.exp(-x * x)
function relief(x, y) {
  let tendon = 0
  for (const [base, knuckle, h] of [
    [-12, -27, 115],
    [-4, -7, 121],
    [5, 14, 116],
    [12, 32, 104],
  ]) {
    const dx = x - base - ((knuckle - base) * (y - 30)) / (h - 30)
    tendon += 0.68 * bell(dx / 3.25) * bell((y - 79) / 32) + 1.83 * bell(dx / 6.7) * bell((y - h) / 9)
  }
  const vein = x + 18 + Math.sin(y * 0.134) * 1.6 - (y - 54) * 0.24
  return tendon + 0.4 * bell(vein / 1.7) * bell((y - 62) / 26)
}

// Re-proportion the actual bind pose and the skin together, in mm. Shorten
// mostly the long proximal bones; keep the length of the nail bed. Widen
// across the shaft, not along it, and keep the palm and webs continuous.
const originalJoints = joints.map((j) => new Vector3(...j.getWorldTranslation()).multiplyScalar(1000))
function palm(v) {
  // Continue the sculpt's oval wrist up the forearm, inside the sweater.
  // Preserve the carpal crease and all points beyond it on the hand.
  const y = (v.y - 35) * 1.052
  const u = Math.max(0, (-y - 5) / 31.82)
  return new Vector3(
    v.x * 1.103 * (1 + 0.21 * u * u),
    y - 62 * u * u * (2 - u),
    v.z * 1.1 * (1 + 0.29 * u * u),
  )
}
const centres = originalJoints.map(palm),
  sections = []
const lengths = [
  [41, 22, 18.5],
  [44, 24.5, 21],
  [41, 23.5, 21],
  [33, 18.5, 17.5],
  [46, 26.5, 20],
]
for (const [digit, links] of lengths.entries()) {
  const start = digit === 4 ? 31 : 4 + digit * 7
  for (const [j, length] of links.entries()) {
    const k = start + j
    const dir = originalJoints[k + 1].clone().sub(originalJoints[k])
    const scale = length / dir.length()
    dir.normalize()
    centres[k + 1] = centres[k].clone().addScaledVector(dir, length)
    sections[k] = { dir, scale, j, digit, length }
  }
  for (const j of [1, 2]) {
    centres[start + 6 - j] = centres[start + j]
    sections[start + 6 - j] = sections[start + j]
  }
}

function sculpt(point, ids, weights) {
  const result = new Vector3()
  for (let i = 0; i < 4; i++) {
    if (!weights[i]) continue
    const k = ids[i],
      part = sections[k]
    if (!part) {
      result.addScaledVector(palm(point), weights[i])
      continue
    }
    const { dir, scale, j, digit, length } = part
    const radial = point.clone().sub(originalJoints[k])
    const along = radial.dot(dir)
    radial.addScaledVector(dir, -along)
    const thumb = digit === 4
    const joint =
      (j === 1 ? 0.12 : j === 2 ? 0.065 : 0) * bell(along / 5.4) +
      (j === 0 ? 0.115 : j === 1 ? 0.065 : 0) * bell((along - length / scale) / 6)
    const pad = j === 2 ? 0.056 * bell((along - 10) / 6.5) : 0
    const width = (thumb ? 1.11 : 1.155) + joint + pad
    radial.multiplyScalar(width)
    radial.z *= thumb ? 1.075 : 1.09
    result.addScaledVector(radial.add(centres[k]).addScaledVector(dir, along * scale), weights[i])
  }
  return result
}

function mesh() {
  const doc = new Document(),
    buffer = doc.createBuffer()
  const data = (kind, values) => doc.createAccessor().setType(kind).setArray(values).setBuffer(buffer)
  const scene = doc.createScene('Sunward Flake')
  const root = doc.createNode('Carpus')
  const skeleton = doc.createSkin().setSkeleton(root)
  const inverse = []
  for (const [i, joint] of joints.entries()) {
    const [x, y, z] = centres[i].toArray().map((v) => v * 0.001)
    const pivot = doc.createNode(joint.getName()).setTranslation([x, y, z])
    root.addChild(pivot)
    skeleton.addJoint(pivot)
    inverse.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1)
  }
  skeleton.setInverseBindMatrices(data('MAT4', new Float32Array(inverse)))
  const position = [],
    normal = [],
    tex = [],
    weights = [],
    bones = [],
    indices = []
  for (const m of meshes)
    for (const prim of m.listPrimitives()) {
      const attr = (key) => prim.getAttribute(key)
      const map = src.listMaterials().indexOf(prim.getMaterial())
      const input = attr('POSITION').getArray(),
        triangles = prim.getIndices().getArray()
      const [reduced] = MeshoptSimplifier.simplify(
        triangles,
        input,
        3,
        map === 0 ? 105000 : map === 1 ? 1998 : triangles.length,
        0.00145,
      )
      const lo = attr('POSITION').getMin([]),
        hi = attr('POSITION').getMax([])
      const remap = new Map()
      for (const index of reduced) {
        if (!remap.has(index)) {
          remap.set(index, position.length / 3)
          const [x, y, z] = attr('POSITION')
            .getElement(index, [])
            .map((t) => t * 1000)
          const ids = attr('JOINTS_0').getElement(index, [])
          const influence = attr('WEIGHTS_0').getElement(index, [])
          const at = sculpt(new Vector3(x, y, z), ids, influence)
          let [nx, ny, nz] = attr('NORMAL').getElement(index, [])
          const w = Math.max(0, Math.min(1, (z + 1) / 10)) * Math.max(0, nz)
          const ridge = map ? 0 : w * relief(x, y)
          if (!map) {
            nx -= w * (relief(x + 0.25, y) - relief(x - 0.25, y)) * 2
            ny -= w * (relief(x, y + 0.25) - relief(x, y - 0.25)) * 2
            tex.push(...uv(...attr('TEXCOORD_0').getElement(index, [])))
          } else {
            tex.push(
              ...nailUV(map, (x * 0.001 - lo[0]) / (hi[0] - lo[0]), (y * 0.001 - lo[1]) / (hi[1] - lo[1])),
            )
          }
          // Inverse transpose of the local stretch, including the slopes
          // added at the interphalangeal joints.
          const tangent = (dx, dy, dz) => sculpt(new Vector3(x + dx, y + dy, z + dz), ids, influence).sub(at)
          const a = tangent(0.05, 0, 0),
            b = tangent(0, 0.05, 0),
            c = tangent(0, 0, 0.05)
          const n = b
            .clone()
            .cross(c)
            .multiplyScalar(nx)
            .addScaledVector(c.clone().cross(a), ny)
            .addScaledVector(a.cross(b), nz)
          const scale = n.length()
          position.push(at.x * 0.001, at.y * 0.001, (at.z + ridge) * 0.001)
          normal.push(n.x / scale, n.y / scale, n.z / scale)
          bones.push(...ids)
          // Limit blended rotation to the joint itself. The support bones
          // turn half way and preserve the volume of the knuckle.
          const blend = influence.map(
            (v, i) =>
              v ** 1.35 *
              (ids[i] >= 8 && (ids[i] === 35 || ids[i] === 36 || [1, 2].includes(ids[i] % 7)) ? 1.55 : 1),
          )
          const total = blend.reduce((a, v) => a + v, 0)
          const bytes = blend.map((v) => Math.round((255 * v) / total))
          bytes[bytes.indexOf(Math.max(...bytes))] += 255 - bytes.reduce((a, v) => a + v, 0)
          weights.push(...bytes)
        }
        indices.push(remap.get(index))
      }
    }
  if (position.length / 3 > 65535) throw Error('Unexpected vertex count')
  const body = doc
    .createPrimitive()
    .setAttribute('POSITION', data('VEC3', new Float32Array(position)))
    .setAttribute('NORMAL', data('VEC3', new Float32Array(normal)))
    .setAttribute(
      'TEXCOORD_0',
      data('VEC2', new Uint16Array(tex.map((t) => Math.round(65535 * t)))).setNormalized(true),
    )
    .setAttribute('JOINTS_0', data('VEC4', new Uint8Array(bones)))
    .setAttribute('WEIGHTS_0', data('VEC4', new Uint8Array(weights)).setNormalized(true))
    .setIndices(data('SCALAR', new Uint16Array(indices)))
  scene
    .addChild(root)
    .addChild(
      doc.createNode('Hand').setSkin(skeleton).setMesh(doc.createMesh('Skin and nails').addPrimitive(body)),
    )
  doc.getRoot().getAsset().copyright = src.getAsset().copyright
  console.log(`${position.length / 3} vertices, ${indices.length / 3} triangles, ${joints.length} pivots`)
  return io.write('public/hand/climber.glb', doc)
}
await mesh()
if (!process.argv.includes('--mesh-only')) {
  const base = 'https://upload.wikimedia.org/wikipedia/commons/'
  const photos = await Promise.all([
    original('dorsal.jpg', base + '3/3b/Hand_male_1.jpg'),
    original('palm.jpg', base + '1/14/A_hand.jpg'),
  ])
  await skin(meshes[0].listPrimitives()[0], ...photos)
}
