import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { elevation } from './elevation.mjs'
import { cells, landscape, noise } from './land.mjs'
import { atlas, frame } from './canopy.mjs'

const destination = fileURLToPath(new URL('../../public/valley/', import.meta.url))
await mkdir(destination, { recursive: true })

// One small periodic greyscale map for vertical faces, where a top-down
// terrain texture alone would smear. Runtime uses two differently scaled reads.
async function stone() {
  const size = 512
  const detail = Buffer.alloc(size * size)
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const u = i / size,
        v = j / size
      const tile = (sx, sy) =>
        (noise(i / sx, j / sy) * (1 - u) + noise((i - size) / sx, j / sy) * u) * (1 - v) +
        (noise(i / sx, (j - size) / sy) * (1 - u) + noise((i - size) / sx, (j - size) / sy) * u) * v
      const speckle = tile(1, 1)
      const seam = Math.abs(tile(44, 165) + tile(5, 14) * 0.11 + speckle * 0.037)
      const variation = tile(13, 36) * 49 + tile(3, 7) * 40 + speckle * 30 - 83 * Math.exp(-seam * 53)
      detail[j * size + i] = Math.max(0, Math.min(255, 132 + variation))
    }
  }
  return sharp(detail, { raw: { width: size, height: size, channels: 1 } })
    .webp({ quality: 92 })
    .toFile(destination + 'granite.webp')
}

function pack({ positions, mesh, hidden, trees }) {
  // Sixteen spatial groups, each near-to-far and in GPU-ready planar arrays.
  const groups = Array.from({ length: 16 }, () => [])
  for (const tree of trees) {
    const { x, z } = tree
    groups[
      (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0) + (Math.abs(x) > 1450 ? 4 : 0) + (Math.abs(z) > 1450 ? 8 : 0)
    ].push(tree)
  }
  const header = new Uint32Array([0x594f5302, cells, ...groups.map((g) => g.length)])
  const buffers = [header, positions, mesh, hidden]
  for (const group of groups) {
    const origins = new Int16Array(group.length * 3),
      sizes = new Int16Array(group.length * 3)
    const styles = new Uint8ClampedArray(group.length * 4)
    group.forEach((tree, i) => {
      const { x, y, z, h, tint } = tree
      const [id, w, projected] = frame(tree)
      origins.set([Math.round(x * 8), Math.round(y * 16), Math.round(z * 8)], 3 * i)
      sizes.set([Math.round(h * 64), Math.round(w * 64), Math.round(projected * 64)], 3 * i)
      styles.set([id, ...tint.map((v) => v * 128)], 4 * i)
      assert.ok(id >= 0 && id < 192 && tree.distance > 450 && h > 0 && Math.abs(w) < 100)
      const top = y + (h + (projected * Math.hypot(x, z)) / Math.hypot(x, y + h / 2, z)) / 2
      assert.ok(Math.hypot(x, z) - Math.hypot(w, projected) / 2 > 320 || top < -560)
    })
    buffers.push(origins, sizes, styles)
  }
  return Buffer.concat(buffers.map((a) => Buffer.from(a.buffer)))
}

const dem = await elevation()
const land = landscape(dem)
let min = Infinity,
  max = -Infinity,
  clearance = Infinity
land.mesh.forEach((v, k) => {
  const x = land.positions[k % (cells + 1)],
    z = land.positions[Math.floor(k / (cells + 1))]
  min = Math.min(min, v / 16)
  max = Math.max(max, v / 16)
  if (v / 16 > -560) clearance = Math.min(clearance, Math.hypot(x, z))
})
assert.ok(clearance > 340 && min < -600 && max > 400 && land.trees.length > 35000)
const data = pack(land)
const [ground, canopy, granite] = await Promise.all([
  sharp(land.rgb, { raw: { width: land.n, height: land.n, channels: 3 } })
    .webp({ quality: 91, effort: 5 })
    .toFile(destination + 'merced.webp'),
  atlas(destination + 'crowns.webp'),
  stone(),
  writeFile(destination + 'sierra.bin', data),
])
console.log({
  min,
  max,
  clearance,
  trees: land.trees.length,
  triangles: land.triangles,
  meshAndTrees: data.length,
  terrain: ground.size,
  canopy: canopy.size,
  detail: granite.size,
})
