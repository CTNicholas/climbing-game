// Generate the crown atlas from local 3D branch/foliage models, not photographs.
// Frame selection is fixed for this pitch: even a 5 m camera move changes
// the viewing angle by well under a degree. No impostor popping during orbits.
import sharp from 'sharp'
import { random } from './land.mjs'

const pitches = [-12, 8, 27, 44, 63, 83].map((a) => (a * Math.PI) / 180)
const wide = (species) => (species < 6 ? 0.42 : 1.16)
const tall = (species, pitch) => 1.085 * Math.cos(pitch) + wide(species) * Math.abs(Math.sin(pitch))
const tau = Math.PI * 2

export function frame({ x, y, z, h, width, species }) {
  const angle = Math.atan2(-y - h * 0.5, Math.hypot(x, z))
  const row = pitches.reduce((a, p, i) => (Math.abs(angle - p) < Math.abs(angle - pitches[a]) ? i : a), 0)
  const side = 0.48 * z + 0.42 * x
  const azimuth = Math.round((Math.atan2(Math.abs(side), 0.48 * x - 0.42 * z) * 3) / Math.PI)
  const w = (width * wide(species)) / (species < 6 ? 0.28 : 0.92)
  return [32 * row + 8 * azimuth + species, side < 0 ? -w : w, h * tall(species, angle)]
}

// Small shaded ellipsoids stand for branchlets. Model coordinates use tree
// height as the unit. Short lower snags and gaps between whorls read at 1 km.
function grow(species) {
  const rand = random(62738 + 773 * species)
  const particles = []
  const oak = species >= 6
  const lean = (rand() - 0.5) * 0.048
  function dot(x, y, z, r, bark = false) {
    particles.push({ x: x + y * lean, y, z, r, bark, tone: 0.74 + 0.51 * rand() })
  }
  for (let j = 0; j < 320; j++) {
    const t = j / 320
    dot(0, t * (oak ? 0.68 : 0.99), 0, (0.012 - 0.01 * t) * (oak ? 2.2 : 1), true)
  }
  if (oak) {
    for (let b = 0; b < 36; b++) {
      const a = b * 2.4
      const t = rand()
      const r = (0.15 + rand() * 0.3) * Math.sqrt(1 - t * t)
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        y = 0.42 + 0.42 * t
      for (let j = 0; j < 54; j++) {
        const f = j / 54
        dot(f * x, 0.18 + (y - 0.18) * f, f * z, 0.012, true)
      }
      for (let j = 0; j < 135; j++) {
        dot(
          x + (rand() - 0.5) * 0.21,
          y + (rand() - 0.5) * 0.2,
          z + (rand() - 0.5) * 0.21,
          0.012 + 0.044 * rand(),
        )
      }
    }
  } else {
    const start = [0.31, 0.16, 0.06, 0.11, 0.24, 0.36][species]
    const radius = [0.15, 0.125, 0.16, 0.105, 0.135, 0.142][species]
    const layers = [19, 30, 29, 35, 23, 27][species]
    for (let i = -4; i <= layers; i++) {
      const f = (i + 0.45 * rand()) / layers,
        base = start + (0.98 - start) * f
      if (base < 0.04) continue
      const crown = radius * Math.max(0.04, 1 - f) ** (0.46 + 0.075 * (species % 4))
      const branches = i < 0 ? 2 : 5 + Math.floor(rand() * 4)
      for (let j = 0; j < branches; j++) {
        const a = (tau * j) / branches + 1.46 * i + rand() * 0.8
        const size = crown * (0.42 + 0.66 * rand())
        const rise = (rand() - 0.53) * 0.095
        const ca = Math.cos(a),
          sa = Math.sin(a)
        for (let p = 1; p <= 12; p++) {
          const t = p / 12,
            d = t * size
          const y = base + rise * t - 0.16 * size * Math.sin(Math.PI * t)
          dot(d * ca, y, d * sa, 0.0037, true)
          if (i < 0 || p < 3 || rand() < 0.08) continue
          for (let side = -1; side <= 1; side++) {
            const reach = side * (1.3 - t) * (0.065 + 0.18 * rand()) * size
            const r = (0.007 + rand() * 0.013) * (1 - 0.42 * f)
            dot(d * ca + reach * sa, y + (rand() - 0.4) * 0.034, d * sa - reach * ca, r)
          }
        }
      }
    }
  }
  // Orthographic shadow map in the same sun basis used for the terrain.
  const front = new Float32Array(256 ** 2).fill(-2)
  for (const p of particles) {
    const u = 128 + Math.round(p.x * 176),
      v = 128 + Math.round(((p.y - 0.5) * 0.638 - p.z * 0.77) * 176)
    p.key = u + 256 * v
    p.depth = 0.77 * p.y + 0.638 * p.z
    const rad = Math.ceil(176 * p.r)
    for (let i = -rad; i <= rad; i++) {
      for (let j = -rad; j <= rad; j++) {
        if (i * i + j * j > rad * rad) continue
        const k = p.key + i + 256 * j
        front[k] = Math.max(front[k], p.depth)
      }
    }
  }
  for (const p of particles) p.sun = Math.exp((p.depth - front[p.key]) * (oak ? 8 : 15))
  return particles
}

function project(particles, species, tilt, azimuth, dst, frameId) {
  const width = 128,
    height = 256
  const zBuffer = new Float32Array(width * height).fill(-3)
  const sx = width / wide(species),
    sy = height / tall(species, tilt)
  const ct = Math.cos(tilt),
    st = Math.sin(tilt),
    ca = Math.cos(azimuth),
    sa = Math.sin(azimuth)
  const lx = 0.638 * sa,
    ly = 0.77 * ct - 0.638 * ca * st,
    lz = 0.77 * st + 0.638 * ca * ct
  const x0 = (frameId % 16) * width,
    y0 = Math.floor(frameId / 16) * height
  for (const p of particles) {
    const f = ca * p.z - sa * p.x
    const x = width / 2 + (ca * p.x + sa * p.z) * sx
    const y = height / 2 - ((p.y - 0.5) * ct - f * st) * sy
    const z = (p.y - 0.5) * st + f * ct
    const rx = Math.max(1, sx * p.r),
      ry = Math.max(1, sy * p.r * (p.bark ? 1 : 1.35))
    const imax = Math.min(width - 3, x + rx),
      jmax = Math.min(height - 3, y + ry)
    for (let j = Math.max(3, Math.ceil(y - ry)); j <= jmax; j++) {
      const ny = (y - j) / ry
      for (let i = Math.max(3, Math.ceil(x - rx)); i <= imax; i++) {
        const nx = (i - x) / rx,
          nz2 = 1 - nx * nx - ny * ny
        if (nz2 <= 0) continue
        const nz = Math.sqrt(nz2),
          key = j * width + i,
          depth = z + nz * p.r
        if (depth < zBuffer[key]) continue
        zBuffer[key] = depth
        const sun = p.sun * (0.3 + 0.7 * Math.max(0, nx * lx + ny * ly + nz * lz))
        const l = (0.225 + 0.224 * p.y + 0.94 * sun) * p.tone
        const offset = ((y0 + j) * (width * 16) + x0 + i) * 4
        dst[offset] = (p.bark ? 115 : 99) * l
        dst[offset + 1] = (p.bark ? 98 : 117) * l + 6
        dst[offset + 2] = (p.bark ? 83 : 77) * l + 13 * (1 - sun)
        dst[offset + 3] = 255
      }
    }
  }
}

export async function atlas(path) {
  const width = 2048,
    height = 3072
  const data = Buffer.alloc(4 * width * height)
  for (let i = 0; i < 8; i++) {
    const tree = grow(i)
    pitches.forEach((pitch, row) => {
      for (let a = 0; a < 4; a++) project(tree, i, pitch, (a * Math.PI) / 3, data, 32 * row + 8 * a + i)
    })
  }
  return sharp(data, { raw: { width, height, channels: 4 } })
    .resize(1024, 1536)
    .webp({ quality: 90, alphaQuality: 96, effort: 5 })
    .toFile(path)
}
