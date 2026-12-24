import { clamp, mix, ramp } from '../../../core/math'
import { bell } from './surface'

const { abs, ceil, cos, floor, hypot, max, min, PI, sin } = Math

export function random(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

export function noise(seed: number) {
  const next = random(seed)
  const values = Float32Array.from({ length: 4096 }, next)
  return (x: number, y: number) => {
    const i = floor(x),
      j = floor(y)
    const s = x - i,
      t = y - j
    const a = i & 63,
      b = (i + 1) & 63,
      low = (j & 63) << 6,
      high = ((j + 1) & 63) << 6
    const u = s * s * (3 - 2 * s)
    const under = values[low + a] + (values[low + b] - values[low + a]) * u,
      over = values[high + a] + (values[high + b] - values[high + a]) * u
    return under + (over - under) * t * t * (3 - 2 * t)
  }
}

export function pitted(seed: number) {
  const next = random(seed)
  const tile = new Float32Array(65536)
  for (let i = 0; i < 1300; i++) {
    const x = 256 * next(),
      y = 256 * next(),
      radius = 1 + 1.3 * next() ** 2,
      depth = 0.3 + 0.7 * next()
    for (let v = floor(y - 6); v < y + 6; v++) {
      for (let u = floor(x - 6); u < x + 6; u++) {
        const k = ((v & 255) << 8) | (u & 255)
        tile[k] = max(tile[k], depth * bell(hypot(u + 0.5 - x, v + 0.5 - y) / radius))
      }
    }
  }
  return (x: number, y: number) => {
    const i = floor(8 * x),
      j = floor(8 * y)
    const s = 8 * x - i,
      low = (j & 255) << 8,
      high = ((j + 1) & 255) << 8,
      a = i & 255,
      b = (i + 1) & 255
    const under = tile[low | a] + (tile[low | b] - tile[low | a]) * s,
      over = tile[high | a] + (tile[high | b] - tile[high | a]) * s
    return under + (over - under) * (8 * y - j)
  }
}

export class Patch {
  private readonly data: Float32Array

  constructor(
    private readonly left: number,
    private readonly bottom: number,
    private readonly width: number,
    private readonly height: number,
    private readonly scale: number,
  ) {
    this.data = new Float32Array(width * height)
  }

  dab(x: number, y: number, radius: number, ink: number) {
    const cx = (x - this.left) * this.scale,
      cy = (y - this.bottom) * this.scale,
      r = radius * this.scale
    for (let j = max(0, floor(cy - r - 1)); j <= min(this.height - 1, ceil(cy + r)); j++) {
      for (let i = max(0, floor(cx - r - 1)); i <= min(this.width - 1, ceil(cx + r)); i++) {
        const cover = ink * clamp(r + 0.5 - hypot(i + 0.5 - cx, j + 0.5 - cy))
        const k = j * this.width + i
        this.data[k] += (1 - this.data[k]) * cover
      }
    }
  }

  at(x: number, y: number) {
    const u = (x - this.left) * this.scale - 0.5,
      v = (y - this.bottom) * this.scale - 0.5
    const i = floor(u),
      j = floor(v)
    if (i < 0 || j < 0 || i >= this.width - 1 || j >= this.height - 1) return 0
    const { data, width } = this
    const k = j * width + i,
      s = u - i
    return mix(mix(data[k], data[k + 1], s), mix(data[k + width], data[k + width + 1], s), v - j)
  }
}

const arch = [
  [13.4, 8.2, 1.7],
  [18, 9.6, 2.6],
  [25, 11.4, 2.6],
  [33, 13.2, 2.2],
  [40, 14.2, 1.8],
  [46, 13.2, 1.4],
  [51, 10.6, 0.9],
  [56, 7.2, 0.3],
]

function brow(a: number, column: number) {
  let i = 1
  while (i < arch.length - 1 && arch[i][0] < a) i++
  const t = clamp((a - arch[i - 1][0]) / (arch[i][0] - arch[i - 1][0]))
  return mix(arch[i - 1][column], arch[i][column], t)
}

export function eyebrow(seed: number) {
  const next = random(seed)
  const patch = new Patch(8, 0, 520, 230, 9.6)
  for (let i = 0; i < 700; i++) {
    const a = mix(15, 53, next()),
      side = 2 * next() - 1
    patch.dab(a, brow(a, 1) + side * brow(a, 2) * 0.8, 1.2, 0.05 * (1 - side * side * 0.6) * ramp(13, 24, a))
  }
  const hairs = 290
  for (let i = 0; i < hairs; i++) {
    const t = (i + next()) / hairs
    const root = mix(13.6, 53.5, t ** 1.08),
      side = 1.7 * next() - 1
    const rise = mix(1.3, 0.42 - 0.5 * side, ramp(13, 25, root)) - 0.62 * ramp(35, 52, root)
    let angle = rise + 0.42 * (next() - 0.5),
      a = root,
      y = brow(root, 1) + side * brow(root, 2)
    const steps = Math.round(
      (mix(4.4, 7.4, ramp(13, 25, root)) - 2.4 * ramp(40, 54, root)) * (2.4 + 1.2 * next()),
    )
    const ink = (0.44 + 0.42 * next()) * mix(0.8, 1, ramp(13, 20, root)),
      width = 0.05 + 0.035 * next(),
      curl = (0.32 + 0.34 * next()) / steps
    for (let k = 0; k < steps; k++) {
      const taper = 1 - (k / steps) ** 2.4
      patch.dab(a, y, width * (0.35 + 0.65 * taper), ink * (0.25 + 0.75 * taper))
      a += 0.29 * cos(angle)
      y += 0.29 * sin(angle)
      angle -= curl
    }
  }
  return patch
}

export function freckles() {
  const next = random(48611)
  const patch = new Patch(-70, -60, 700, 440, 5)
  for (let i = 0; i < 1300; i++) {
    const x = 132 * next() - 66,
      y = 82 * next() - 58,
      a = abs(x)
    const likely =
      0.8 * bell(x / 15) * bell((y + 20) / 14) +
      0.8 * bell((a - 33) / 15) * bell((y + 22) / 10) +
      0.08 * bell((y - 16) / 14)
    const size = 0.2 + 0.55 * next() ** 3
    if (next() < likely) patch.dab(x, y, size, 0.12 + 0.34 * next())
  }
  patch.dab(-29.5, -58, 0.6, 0.85)
  patch.dab(41, -44, 0.42, 0.7)
  return patch
}

export function iris(seed: number) {
  const next = random(seed)
  const fibres = new Float32Array(512)
  for (const [count, weight] of [
    [17, 0.3],
    [47, 0.4],
    [128, 0.5],
  ]) {
    const values = Array.from({ length: count }, next)
    for (let i = 0; i < 512; i++) {
      const at = (i * count) / 512,
        k = floor(at),
        t = at - k
      fibres[i] += weight * mix(values[k], values[(k + 1) % count], t * t * (3 - 2 * t))
    }
  }
  return (angle: number) => fibres[floor((angle / (2 * PI) + 1) * 512) & 511] / 1.2
}
