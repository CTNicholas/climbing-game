import { type BufferGeometry, DoubleSide, type Intersection, type Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import type { Grip } from '../../core/rig'
import { clamp, mix, ramp } from '../../core/math'
import { type BakedFace, bakedGranite, hasDeposits } from './pillar'
import { exfoliate } from './plates'
import { shelves } from './shelves'
import { frontSurface, surfaceGrid, type Strip } from './surface'

const { abs, min, max, floor, exp } = Math

function hash(x: number, y: number) {
  let k = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801)
  k = Math.imul(k ^ (k >>> 15), 2246822507)
  return ((k ^ (k >>> 13)) >>> 0) / 2147483648 - 1
}

function noise(x: number, y: number) {
  const ix = floor(x),
    iy = floor(y)
  const u = x - ix,
    v = y - iy
  const a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v)
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), a), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), a), b)
}

function kink(t: number, seed: number) {
  const i = floor(t)
  return mix(hash(i, seed), hash(i + 1, seed), t - i)
}

function plate(d: number, bevel: number, run: number) {
  return ramp(-0.68 * bevel, 0.68 * bevel, d) * clamp(1 - d / run)
}

export const shearUV = [0.199, 0.096, 0.186, 0.507] as const
const size = 384
function displacement(tile: Uint8Array, x: number, y: number) {
  const [a, b, du, dv] = shearUV
  const u = (a * x + b * y + du) * size - 0.5,
    v = (a * y - b * x + dv) * size - 0.5
  const i = floor(u),
    j = floor(v)
  const l = ((i % size) + size) % size,
    r = (l + 1) % size
  const d = (((j % size) + size) % size) * size,
    t = (d + size) % (size * size)
  const value = mix(mix(tile[d + l], tile[d + r], u - i), mix(tile[t + l], tile[t + r], u - i), v - j)
  return (value - 128) * 0.00031
}

const faults = [
  [-0.38, -0.04, 0.14, 1.35, 0.056, 0.013],
  [0.9, 0.13, -0.25, 1.26, 0.033, 0.006],
  [-1.58, 0.85, -0.33, 0.96, 0.042, 0.008],
  [0.02, 0.93, -0.14, 1.35, 0.024, 0.008],
  [1.17, 1.23, -0.42, 0.78, 0.042, 0.011],
  [-1.41, 1.64, 0.33, 1.13, 0.036, 0.01],
  [0.29, 2.09, 0.32, 0.8, 0.029, 0.006],
  [-1.5, 2.64, -0.31, 1.38, 0.064, 0.017],
  [1.47, 2.98, 0.06, 1.04, 0.036, 0.01],
  [-0.38, 3.16, -0.18, 0.55, 0.02, 0.007],
  [1.18, 3.66, 0.31, 0.67, 0.041, 0.014],
  [-0.85, 3.8, 0.32, 1.22, 0.034, 0.009],
  [0.15, 4.52, -0.06, 1.64, 0.084, 0.017],
  [-0.72, 5.25, 0.41, 0.92, 0.065, 0.02],
  [0.75, 5.8, -0.12, 2.15, 0.04, 0.014],
]

function split(y: number) {
  return -0.44 + 0.153 * y + 0.065 * noise(y * 1.26, 8.2) + 0.022 * kink(y * 3.6, -2)
}
function joint(d: number, aperture: number, depth: number) {
  const crack = ramp(-0.011, 0.011, aperture - abs(d))
  return depth * (0.32 * plate(-d - aperture, 0.019, 0.151) - crack)
}

function fractures(x: number, y: number, chip: number, rift: boolean) {
  const rough = 0.007 * kink(7.8 * y, 62) + 0.004 * noise(x * 21.5, y * 24)
  const right = y - 1.338 + 0.24 * (x - 0.42) - 0.56 * chip - 0.013 * kink(10.2 * x, 91)
  const west = x + 0.99 + 0.61 * (y - 1.75) - rough - 0.017 * kink(y * 7.1, 41)
  const slots =
    joint(right, 0.012 + 0.17 * chip, 0.039) * ramp(0.236, 0.381, x) * ramp(0.72, 0.54, x) +
    joint(west, 0.013 - 0.29 * chip, 0.039) * ramp(1.49, 1.67, y) * ramp(1.96, 1.8, y)
  if (rift) return slots
  const main = x - split(y) + rough + 0.013 * kink(y * 5.1, 11)
  const opening = 0.012 + 0.006 * kink(y * 3.35, -31) + 0.003 * kink(y * 12.4, -7)
  const left = ramp(0.71, 0.94, y) * ramp(1.73, 1.51, y) * (1 - 0.69 * ramp(0.14, 0, abs(y - 1.17)))
  const upper = x - 0.395 + 0.48 * (y - 3.84) - 0.55 * chip + 0.029 * kink(5.8 * y, 3)
  const branch = main + 0.18 * (y - 2.7) + 0.03 * kink(y * 5.2, 4)
  return (
    joint(main, opening, 0.052) * left +
    slots +
    joint(upper, 0.011 - 0.26 * chip, 0.039) * ramp(3.18, 3.55, y) * ramp(4.16, 3.87, y) +
    joint(branch, opening, 0.042) * ramp(2.04, 2.41, y) * ramp(3.01, 2.79, y)
  )
}

function buttresses(x: number, y: number, chip: number, grain: number) {
  const edge = 0.029 * kink(2.41 * y, 59) + 0.01 * kink(8.7 * y, 73) + 0.002 * grain
  if (x > 0.7) {
    const split = 1.61 + 0.16 * (y - 1.3) - 0.38 * max(0, y - 2.17) + 0.34 * max(0, y - 3.76) + edge - x
    const toe = y - 0.28 * x + 0.09 + chip
    const shoulder = 2.43 + 0.2 * x + 0.64 * chip - y
    const blade = min(
      0.49 * (x - 0.77) - 0.033 * y + 0.29 * chip,
      0.21 + 0.062 * min(1.44, y) - 0.06 * (x - 1),
      0.14 + 0.32 * split,
      2.1 * split,
      1.55 * toe,
      0.61 * shoulder,
    )
    const crown = min(
      -1.34 * shoulder,
      0.22 + 0.14 * edge,
      0.38 * (x - 1.03 + 0.028 * (y - 3.15)),
      1.82 * (split + 0.18),
    )
    const foot = min(0.23 * (x - 0.81), -1.13 * (toe + 0.03), 0.32 - 0.17 * abs(y), 0.86 * (split + 0.23))
    return max(0, blade, crown, foot)
  }
  const joint = -0.55 - 0.091 * y + 0.285 * max(0, y - 1.36) - x + 0.59 * edge
  const west = min(
    0.16 * (x + 1.46),
    0.068 + 0.034 * y,
    1.31 * joint,
    0.55 * (y - 0.27 - 0.34 * (x + 0.65) + chip),
    2.38 - 0.14 * (x + 1.1) - y + chip,
  )
  const outside = min(
    1.32 * (-1.71 - 0.076 * y + 0.21 * max(0, y - 1.83) - x - edge),
    0.33 + 0.064 * y,
    0.91 * (x + 2.21 + edge),
    y + 0.76 + 0.33 * x + chip,
    3.35 + 0.63 * (x + 1.61) - y + chip,
  )
  return max(0, west, outside)
}

function outerBank(x: number, y: number) {
  const distance = abs(x) - 2.06
  if (distance <= 0 || distance > 4.1) return 0
  const split = x - 0.166 * y + 0.151 * kink(y * 0.92, 41) + 0.048 * noise(3.1 * x, 4.7 * y)
  const u = abs(split) - 2.12
  const v = y - 0.37 * x + 0.143 * kink(x * 1.79, 7) + 0.066 * noise(3.6 * x, 2.72 * y)
  const corner = min(0.21 + 0.18 * u, 0.63 - 0.34 * u - 0.07 * v, 1.43 * (1.32 - u) - 0.19 * v, 2.56 - v)
  const crown = min(0.31 * u + 0.031 * v, 1.26 * (v - 2.49), 1.64 * (1.11 - u) + 0.119 * v, 0.71 - 0.32 * u)
  const block = min(0.51 - 0.076 * v, 1.18 * (u - 0.92) + 0.071 * v, 0.72 * (2.14 - u), 0.71 * v + 0.74)
  const toe = min(0.105 + 0.19 * u, 1.07 * (u - 1.77) - 0.071 * v, 1.38 * (2.87 - u), 0.29 * (4.73 - v))
  const damage = 0.109 * noise(x * 2.29, v * 1.2) - 0.064 * abs(noise(split * 6.31, y * 3.1))
  return ramp(0, 0.75, distance) * ramp(4.1, 2.6, distance) * (max(-0.09, corner, crown, block, toe) + damage)
}

type Bake = ReturnType<typeof bakedGranite>

function relief(x: number, y: number, tile: Uint8Array, baked?: Bake) {
  const away = max(abs(x) - 1.3, abs(y - 2) - 3, 0)
  const face = baked?.face
  const folded = baked && hasDeposits(baked.face)
  const edge = 0.111 * kink(y * 0.76, 4) + 0.036 * kink(y * 3.6, 31)
  const crest = max(0, -x - 2.03 + edge * (folded ? ramp(-3.55, -2.15, x) : 1))

  const rib = x - y * 0.041
  let z =
    -crest * (1.01 + 0.16 * ramp(0.6, 5, crest)) -
    max(0, x - 4) * 0.29 -
    0.056 * y -
    0.02 +
    115 * ramp(-433, -635, y) -
    135 * ramp(254, 336, y)
  z += ramp(1, 12, away) * (0.72 * noise(rib * 0.56, y * 0.115) - 0.49 * abs(noise(0.94 * rib, 0.25 * y)))
  z += ramp(3, 90, away) * (11 * noise(rib * 0.062, y * 0.012) + 5 * noise(rib * 0.12, 0.038 * y))
  z += ramp(55, 280, away) * (16 * noise(rib * 0.014, y * 0.008) + 5 * noise(rib * 0.21, y * 0.045))

  if (x < -1.25) {
    const bevel = -x - 1.67 + 0.055 * kink(1.28 * y, 17)
    z += ramp(-1.25, -2.1, x) * (0.073 * noise(x * 1.8, y * 0.71) - 0.042 * clamp(y - 1, -3, 5))
    z -= 0.23 * clamp(bevel, 0, 0.86)
  }
  if (away > 5) return z

  const u = x - 0.195 * y,
    v = y + 0.19 * x
  const grain = noise(32 * x, 28 * y)
  const sparse = face !== undefined && face !== 'pillar' && face !== 'rift'
  const texture = face === 'sundial' ? 0.23 : sparse ? 0.13 : 0.49
  z +=
    ramp(5, 1, away) *
    (texture * displacement(tile, x, y) +
      0.043 +
      0.029 * noise(1.1 * u, 0.75 * v) -
      0.025 * abs(noise(1.4 * u + 0.4 * v, 1.23 * v)) +
      0.005 * kink(4.7 * u + 1.83 * v, 37) +
      (sparse ? 0.0014 : 0.0029) * grain)
  const chip = 0.019 * kink(5.6 * x - 1.21 * y, 19) + 0.008 * noise(x * 15, y * 14) + 0.004 * kink(43 * x, 41)
  z += shelves(x, y, chip, grain, face) + (sparse ? 0 : fractures(x, y, chip, face === 'rift'))
  if (baked) {
    const swell = 0.039 * noise(1.7 * x + 0.5 * y, 2.3 * v) - 0.018 * abs(noise(3.1 * u, 4.6 * v))
    if (folded) z += outerBank(x, y) * ramp(5, 2, Math.max(0, abs(y - 2) - 3))
    return z + baked.lift(x, y) + swell * ramp(4, 0.7, away)
  }
  z += buttresses(x, y, chip, grain) * ramp(4, 0.7, away)
  z +=
    (0.091 * ramp(2.05, 2.95, y) -
      0.043 * ramp(3.2, 3.9, y) +
      0.091 * ramp(1.26, 2.24, x + 0.21 * kink(y * 0.78, 41)) +
      0.054 * ramp(0.15, 0.87, x - 0.12 * y) -
      0.038 * ramp(-0.95, -1.91, x + y * 0.21)) *
    ramp(4, 0.7, away)

  for (let k = 0; k < faults.length; k++) {
    const f = faults[k],
      dx = x - f[0]
    if (abs(dx) > f[3]) continue
    const t = f[1] + dx * f[2] - y
    if (t < -0.14 || t > 0.75) continue
    const h = t + 0.55 * chip + 0.033 * kink(x * 2.33, k) + 0.009 * kink(9 * x, k)
    const lip = plate(h, 0.019, 0.16 + f[4] * 3.1)
    const notch = clamp(1 - abs(h + 0.014) / 0.016)
    const broken = k === 12 || k === 0 ? 1 : ramp(-0.45, 0.27, noise(2.5 * u, k * 1.4) + 0.18)
    z +=
      (f[4] * lip - f[5] * notch * 0.86) *
      clamp(1.33 - (1.33 * abs(dx)) / f[3]) *
      (0.89 + 0.21 * kink(4 * u, k)) *
      broken
  }
  return z
}

const density = 100
const minX = -3,
  maxX = 2,
  minY = -2.5,
  maxY = 6.5
function axis(start: number, end: number, left: number, right: number) {
  const out = Array.from({ length: (end - start) * density + 1 }, (_, i) => start + i / density)
  let step = 1 / density
  for (let d = step; d < max(left, right); d += step) {
    if (d < left) out.unshift(start - d)
    if (d < right) out.push(end + d)
    step *= 1.118
  }
  return Float32Array.from(out)
}
const xs = axis(minX, maxX, 315, 315),
  ys = axis(minY, maxY, 635, 339)
const W = xs.length,
  H = ys.length
const x0 = xs.indexOf(minX),
  y0 = ys.indexOf(minY)

function interval(values: Float32Array, p: number) {
  let a = 0,
    b = values.length - 1
  while (b - a > 1) {
    const k = (a + b) >> 1
    if (values[k] > p) b = k
    else a = k
  }
  return a
}

function graniteSheet(tile: Uint8Array, baked?: Bake) {
  if (tile.length !== size * size) throw new Error('Invalid granite displacement tile')
  const sample = (x: number, y: number) => relief(x, y, tile, baked)
  const p = new Float32Array(W * H * 3),
    geo = new Float32Array(p.length)
  for (let j = 0, n = 0; j < H; j++) {
    for (let i = 0; i < W; i++, n += 3) {
      const x = xs[i],
        y = ys[j]
      p[n] = x
      p[n + 1] = y
      p[n + 2] = sample(x, y)
      const streak = x - 0.29 * y + 0.082 * kink(y * 1.37, 26) + 0.031 * noise(x * 4, y * 2)
      const coarse = noise(1.31 * streak, 0.63 * y)
      const vein = abs(streak + 0.32 + 0.18 * kink(y * 0.73, 13) + 0.048 * kink(9 * y, 53))
      const vertical = x + 0.029 * noise(x, y * 1.5) + 0.043 * coarse + 0.047 * p[n + 2]
      const run =
        noise(vertical * 4.6, 0.54 * y) +
        0.41 * noise(vertical * 17.2, y * 1.1) +
        0.18 * noise(vertical * 36, y * 2.5)
      geo[n + 1] = clamp(
        0.33 +
          0.53 * coarse +
          0.24 * noise(4.2 * streak, 2.8 * y) +
          0.14 * noise(11 * x, 13 * y) +
          0.32 * ramp(0.094, 0.014, vein) +
          0.2 * run,
      )
      geo[n + 2] = clamp(0.45 - 0.34 * run + 0.27 * noise(x * 0.77, y * 0.27) + 0.075 * noise(26 * x, 17 * y))
    }
  }

  for (let j = 1; j < H - 1; j++)
    for (let i = 1; i < W - 1; i++) {
      const n = (j * W + i) * 3
      let shade = 0
      for (const s of [1, 3, 8, 21, 55]) {
        if (i < s || i + s >= W || j < s || j + s >= H) break
        const dx = xs[i + s] - xs[i - s],
          dy = ys[j + s] - ys[j - s]
        const mx = mix(p[n + 2 - s * 3], p[n + 2 + s * 3], (xs[i] - xs[i - s]) / dx)
        const my = mix(p[n + 2 - W * s * 3], p[n + 2 + W * s * 3], (ys[j] - ys[j - s]) / dy)
        shade += clamp((mx - p[n + 2]) / dx + (my - p[n + 2]) / dy, -0.047, 0.86)
      }
      geo[n] = clamp(exp(-0.79 * shade), 0.06, 1.06)
    }
  const x1 = xs.indexOf(maxX),
    y1 = ys.indexOf(maxY)
  const columns = []
  for (let x = x0; x <= x1; x += density / 2) columns.push(x)
  const bands = [
    { bottom: 0, top: H - 1, columns: [0, x0] },
    { bottom: 0, top: H - 1, columns: [x1, W - 1] },
    { bottom: 0, top: y0, columns },
    { bottom: y1, top: H - 1, columns },
  ]
  for (let bottom = y0; bottom < y1; bottom += density / 2) {
    bands.push({ bottom, top: bottom + density / 2, columns })
  }
  return surfaceGrid(W, p, geo, sample, bands)
}

function exfoliation(base: (x: number, y: number) => number, tile: Uint8Array) {
  const width = 42,
    height = 140,
    p = new Float32Array(width * height * 3),
    geo = new Float32Array(p.length)
  for (let i = 0, n = 0; i < height; i++) {
    const x = mix(-0.56, -1.44, i / (height - 1))
    const edge = 0.89 + 0.17 * (x + 1) + 0.036 * kink(x * 3.1, 72) + 0.009 * kink(x * 14.2, 12)
    const widthAt = 0.22 + 0.077 * noise(x * 2.32, 2)
    const lift = ramp(-1.44, -1.21, x) * ramp(-0.56, -0.81, x)
    for (let j = 0; j < width; j++, n += 3) {
      const t = j / 34
      const turn = ramp(34, 39, j)
      const bevel = 0.003 * noise(x * 29, t * 9) + 0.001 * noise(x * 56, t * 15)
      const y = edge - widthAt * abs(t - 1) + 0.012 * turn + bevel
      const root = base(x, y)
      const front = 0.045 * min(t, 1) + 0.24 * displacement(tile, x, y) + 0.004 * kink(9.1 * x - t, 9) + bevel
      p[n] = x
      p[n + 1] = y
      p[n + 2] = root + front * lift - 0.018 * (1 - ramp(0.04, 0.51, t) * lift) - turn * 0.059
      geo[n] = 1 - 0.35 * turn
      geo[n + 1] = 0.45 + 0.31 * noise(5 * x, 2 * y)
      geo[n + 2] = 0.49 + 0.14 * noise(x * 14, y * 0.5)
    }
  }
  return surfaceGrid(width, p, geo).geometry
}

export type Contact = {
  point: Vector3
  normal: Vector3
  grip: Grip
  purchase: number
  friction: number
}

export class Granite {
  readonly face: 'sunward' | BakedFace
  readonly slab: BufferGeometry
  readonly tiles: readonly Strip[]
  readonly flake: BufferGeometry
  private readonly field: ReturnType<typeof graniteSheet>
  private readonly peel: MeshBVH
  private readonly front: ReturnType<typeof frontSurface>

  static async load(face: Granite['face']) {
    const read = async (name: string) => {
      const response = await fetch(`${import.meta.env.BASE_URL}stone/${name}.bin`)
      if (!response.ok) throw new Error(`Granite ${name}: HTTP ${response.status}`)
      return new Uint8Array(await response.arrayBuffer())
    }
    const bake = face === 'sunward' ? undefined : face
    const [tile, data] = await Promise.all([read('shear'), bake && read(bake)])
    return new Granite(tile, data, bake)
  }

  constructor(tile: Uint8Array, alternate?: Uint8Array, face: BakedFace = 'pillar') {
    const baked = alternate && bakedGranite(alternate, face)
    this.face = baked?.face ?? 'sunward'
    this.field = graniteSheet(tile, baked)
    this.slab = this.field.geometry
    this.tiles = this.field.tiles
    const base = this.base.bind(this)
    this.flake = baked ? exfoliate(baked.blade, base, face) : exfoliation(base, tile)
    this.peel = new MeshBVH(this.flake)
    this.front = frontSurface(this.flake)
  }

  private base(x: number, y: number) {
    const i = x >= minX && x < maxX ? floor((x - minX) * density) + x0 : interval(xs, x)
    const j = y >= minY && y < maxY ? floor((y - minY) * density) + y0 : interval(ys, y)
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]),
      v = (y - ys[j]) / (ys[j + 1] - ys[j])
    return this.field.height(j * W + i, u, v)
  }

  height = (x: number, y: number) => this.front(x, y, this.base(x, y))

  ray(ray: Ray, far = 16): Pick<Intersection, 'point' | 'distance' | 'face'> | null {
    const a = this.field.raycast(ray, far, interval(xs, ray.origin.x), interval(ys, ray.origin.y))
    return this.peel.raycastFirst(ray, DoubleSide, 0.001, a?.distance ?? far) ?? a
  }

  contact(x: number, y: number, foot: boolean): Contact {
    const h = this.height,
      z = h(x, y)
    const l = h(x - 0.053, y),
      r = h(x + 0.053, y),
      b = h(x, y - 0.044),
      t = h(x, y + 0.044)
    const ml = h(x - 0.024, y),
      mr = h(x + 0.024, y)
    const normal = new Vector3(clamp(l - r, -0.11, 0.11), clamp(b - t, -0.104, 0.104), 0.115).normalize()
    const bottom = min(ml, mr, z)
    const recess = max(0, min(l, r) - (foot ? bottom : max(bottom, z - 0.007)))
    const across = max(max(l, ml, z) - min(l, ml, z), max(r, mr, z) - min(r, mr, z))
    const sideSlope = min(z - min(ml, mr), max(ml, mr) - z)
    const padContact = foot ? 1 : ramp(0.048, 0.024, sideSlope)
    const jam = max(ramp(0.012, 0.041, recess), 0.53 * ramp(0.039, 0.08, across) * padContact)
    const up = h(x, y - 0.015) - h(x, y + 0.023)
    let slope =
      0.56 * up +
      0.22 * (b - t) +
      0.15 *
        (h(x - 0.021, y - 0.02) - h(x - 0.021, y + 0.022) + h(x + 0.021, y - 0.02) - h(x + 0.021, y + 0.022))
    if (!foot) {
      const middle = max(0, h(x, y - 0.009) - h(x, y + 0.009))
      const pad = (u: number) => max(0, h(u, y - 0.018) - h(u, y))
      const sides = 0.5 * (pad(x - 0.021) + pad(x + 0.021))
      slope = clamp(slope, 0.9 * min(middle, sides), 0.005 + middle + sides)
    }
    const edge = ramp(0.0025, 0.022, slope)
    const roughness = clamp((abs(z - (ml + mr) * 0.5) + abs(z - 0.5 * (b + t))) * 43)
    const friction = (foot ? 0.83 : 0.54) + 0.205 * roughness
    const purchase = clamp(
      max(jam, edge, 0.16 * roughness * padContact) + (foot ? 0.42 + 0.085 * normal.y : 0.04),
    )
    const grip: Grip = foot
      ? jam > 0.52
        ? 'jam'
        : edge > 0.19
          ? 'edge'
          : purchase >= 0.455
            ? 'smear'
            : 'none'
      : jam > 0.49 && jam > edge
        ? 'jam'
        : slope > 0.028
          ? 'ledge'
          : edge > 0.21
            ? 'crimp'
            : purchase > 0.13
              ? 'sloper'
              : 'none'
    return { point: new Vector3(x, y, z), normal, grip, purchase, friction }
  }
}
