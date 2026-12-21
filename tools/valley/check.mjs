// Standalone data checks. Optional --proof draws an approximate CPU contact
// sheet: no browser, renderer, shader, game, network connection or dev server.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { mock } from 'node:test'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import * as THREE from 'three'
import { Valley } from '../../src/features/scenery/index.ts'

const assets = fileURLToPath(new URL('../../public/valley/', import.meta.url))
const data = await readFile(assets + 'sierra.bin')
const header = new Uint32Array(data.buffer, data.byteOffset, 18)
const cells = header[1],
  n = cells + 1
assert.ok(header[0] === 0x594f5302 && cells % 64 === 0)
const axis = new Float32Array(data.buffer, data.byteOffset + 72, n)
const y = new Int16Array(data.buffer, axis.byteOffset + axis.byteLength, n * n)
const hidden = new Uint8Array(data.buffer, y.byteOffset + y.byteLength, (cells * cells) / 8)
let offset = hidden.byteOffset + hidden.byteLength
const trees = []
for (const count of header.subarray(2)) {
  const bases = new Int16Array(data.buffer, offset, count * 3)
  const dim = new Int16Array(data.buffer, offset + 6 * count, count * 3)
  const style = new Uint8Array(data.buffer, offset + 12 * count, count * 4)
  for (let i = 0; i < count; i++) {
    const [x, y, z] = [bases[3 * i] / 8, bases[3 * i + 1] / 16, bases[3 * i + 2] / 8]
    const [h, w, projected] = [dim[3 * i] / 64, dim[3 * i + 1] / 64, dim[3 * i + 2] / 64]
    const id = style[4 * i],
      tint = style.subarray(4 * i + 1, 4 * i + 4)
    assert.ok(id < 192 && Math.abs(w) > 1 && h > 5 && h < 80)
    const radius = Math.hypot(x, z)
    const top = y + h / 2 + ((projected / 2) * radius) / Math.hypot(radius, y + h / 2)
    assert.ok(radius - Math.hypot(w, projected) / 2 > 320 || top < -560)
    trees.push({ x, y: y + h / 2, z, w, projected, id, tint })
  }
  offset += count * 16
}
assert.equal(offset, data.byteOffset + data.byteLength)
assert.ok(trees.length > 35000)
let closestHigh = Infinity,
  floorMax = -Infinity
for (let j = 0; j < n; j++) {
  assert.ok(!j || axis[j] > axis[j - 1])
  for (let i = 0; i < n; i++) {
    const r = Math.hypot(axis[i], axis[j]),
      h = y[j * n + i] / 16
    if (h > -560) closestHigh = Math.min(closestHigh, r)
    if (r < 345) floorMax = Math.max(floorMax, h)
  }
}
assert.ok(closestHigh > 345 && floorMax < -560)
console.log({ trees: trees.length, grid: n, closestHigh, floorMax })
const ground = await sharp(assets + 'merced.webp')
  .raw()
  .toBuffer({ resolveWithObject: true })
const atlas = await sharp(assets + 'crowns.webp')
  .raw()
  .toBuffer({ resolveWithObject: true })
assert.ok(ground.info.width === 3073 && ground.info.channels === 3)
assert.ok(atlas.info.width === 1024 && atlas.info.height === 1536 && atlas.info.channels === 4)

// Exercise the actual scene constructor, mocking only browser I/O. Estimate
// submissions with Three's sphere culling, not an assumed visible sector.
mock.method(THREE.FileLoader.prototype, 'loadAsync', async (name) => {
  assert.equal(name, 'sierra.bin')
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
})
mock.method(THREE.TextureLoader.prototype, 'loadAsync', async (name) => {
  await sharp(assets + name.replace(/^\/valley\//, '')).metadata()
  return new THREE.Texture()
})
const valley = new Valley()
await valley.ready
mock.restoreAll()
valley.update(3.12, 1.0)
valley.group.updateMatrixWorld()
const camera = new THREE.PerspectiveCamera(41.5, 16 / 9, 0.045, 18000)
camera.position.set(2.1, 1.4, 1.85)
camera.rotation.set(-0.191, 0.944, 0, 'YXZ')
camera.updateMatrixWorld()
const view = new THREE.Frustum().setFromProjectionMatrix(
  new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
)
let instances = 0,
  calls = 0,
  triangles = 0
let first = 0
const expected = Array.from(header.subarray(2)).flatMap((count) => {
  const stand = trees.slice(first, first + count)
  first += count
  return stand
    .reverse()
    .filter(
      ({ x, y, z, w, projected }) => Math.max(Math.abs(w) * 2, projected) >= Math.hypot(x, y, z) * 0.012,
    )
})
let retained = 0
for (const mesh of valley.group.children) {
  const g = mesh.geometry
  instances += g.instanceCount ?? 0
  if (g.isInstancedBufferGeometry) {
    assert.ok(mesh.material.transparent && !mesh.material.depthWrite)
    const { treeRoot, dimensions, species } = g.attributes
    for (let i = 0; i < g.instanceCount; i++) {
      const tree = expected[retained++]
      assert.ok(tree, 'extra crown')
      assert.equal(treeRoot.getX(i) / 8, tree.x)
      assert.equal(treeRoot.getZ(i) / 8, tree.z)
      assert.equal(dimensions.getY(i) / 64, tree.w)
      assert.equal(species.getX(i), tree.id)
    }
  }
  if (view.intersectsObject(mesh)) {
    calls++
    triangles += ((g.instanceCount ?? 1) * g.index.count) / 3
  }
}
assert.equal(instances, expected.length)
assert.ok(
  instances < trees.length * 0.8 && instances > trees.length / 2,
  `${instances} of ${trees.length} crowns`,
)
assert.ok(calls > 0 && calls < valley.group.children.length)
console.log({ defaultCameraDrawCalls: calls, submittedTriangles: triangles, visibleScaleCrowns: instances })

if (process.argv.includes('--proof')) {
  const width = 832,
    height = 468
  const sheet = Buffer.alloc(width * height * 12)
  const views = [
    [-35.91, 10.94],
    [-7, 12],
    [91, 12],
    [30, 55],
  ]
  for (const [panel, [yaw, pitch]] of views.entries()) {
    const a = (yaw * Math.PI) / 180,
      b = (pitch * Math.PI) / 180
    const ca = Math.cos(a),
      sa = Math.sin(a),
      cb = Math.cos(b),
      sb = Math.sin(b)
    const f = height / (2 * Math.tan((20.75 * Math.PI) / 180))
    const depth = new Float32Array(width * height).fill(Infinity)
    const pixel = Buffer.alloc(width * height * 3)
    function project(x, y, z, u, v) {
      const forward = -x * ca + z * sa
      const d = forward * cb - y * sb
      return {
        x: width * 0.5 - (f * (x * sa + z * ca)) / d,
        y: height * 0.5 - (f * (forward * sb + y * cb)) / d,
        d,
        u,
        v,
      }
    }
    function draw(a, b, c, image, w, channels, tint) {
      if (Math.min(a.d, b.d, c.d) <= 0) return
      const lo = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
        hi = Math.min(width - 1, Math.max(a.x, b.x, c.x))
      const top = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))),
        end = Math.min(height - 1, Math.max(a.y, b.y, c.y))
      if (top > end || lo > hi) return
      const dx = b.x - a.x,
        dy = b.y - a.y,
        ex = c.x - a.x,
        ey = c.y - a.y
      const r = 1 / (dx * ey - dy * ex)
      for (let j = top; j <= end; j++)
        for (let i = lo; i <= hi; i++) {
          const k = j * width + i
          const t = ((i - a.x) * ey - (j - a.y) * ex) * r
          const s = ((j - a.y) * dx - (i - a.x) * dy) * r
          if (s < 0 || t < 0 || t + s > 1) continue
          const u = (1 - s - t) / a.d,
            v = t / b.d,
            z = s / c.d,
            d = 1 / (u + v + z)
          if (d >= depth[k]) continue
          const m = Math.round((u * a.u + v * b.u + z * c.u) * d)
          const n = Math.round((u * a.v + v * b.v + z * c.v) * d)
          const l = (n * w + m) * channels
          if (channels === 4 && image[l + 3] < 86) continue
          depth[k] = d
          for (let c = 0; c < 3; c++)
            pixel[k * 3 + c] = Math.min(255, tint ? image[l + c] * Math.sqrt(tint[c] / 128) : image[l + c])
        }
    }
    const p = Array.from(y, (h, k) =>
      project(axis[k % n], h / 16, axis[Math.floor(k / n)], (k % n) * 6, Math.floor(k / n) * 6),
    )
    for (let j = 0; j < cells; j++)
      for (let i = 0; i < cells; i++) {
        const bit = j * cells + i
        if (hidden[bit >> 3] & (1 << (bit & 7))) continue
        const k = i + n * j
        draw(p[k], p[k + n], p[k + 1], ground.data, 3073, 3)
        draw(p[k + 1], p[k + n], p[k + n + 1], ground.data, 3073, 3)
      }
    for (const tree of trees) {
      const { x, y, z, w, projected, id, tint } = tree
      const center = project(x, y, z)
      if (
        center.d < 290 ||
        center.x < -80 ||
        center.x > width + 80 ||
        center.y < -80 ||
        center.y > height + 80
      )
        continue
      const r = Math.hypot(x, z),
        d = Math.hypot(r, y)
      function corner(u, v) {
        const a = w * (u - 0.5),
          b = projected * (0.5 - v)
        return project(
          x - (z / r) * a - (b * x * y) / (r * d),
          y + (b * r) / d,
          z + (x / r) * a - (b * z * y) / (r * d),
          (id % 16) * 64 + 63 * u,
          Math.floor(id / 16) * 128 + 127 * v,
        )
      }
      const a = corner(0, 0),
        b = corner(0, 1),
        c = corner(1, 0),
        e = corner(1, 1)
      draw(a, b, c, atlas.data, 1024, 4, tint)
      draw(c, b, e, atlas.data, 1024, 4, tint)
    }
    for (let i = 0; i < depth.length; i++) {
      const alpha = Math.exp(-((0.00032 * depth[i]) ** 2))
      const j =
        ((Math.floor(i / width) + height * (panel >> 1)) * width * 2 + (i % width) + width * (panel % 2)) * 3
      for (let c = 0; c < 3; c++) sheet[j + c] = alpha * pixel[3 * i + c] + (1 - alpha) * [189, 208, 225][c]
    }
  }
  await sharp(sheet, { raw: { width: width * 2, height: height * 2, channels: 3 } })
    .jpeg({ quality: 95 })
    .toFile(fileURLToPath(new URL('./proof.jpg', import.meta.url)))
}
