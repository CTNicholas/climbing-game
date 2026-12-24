import { ramp } from '../../../core/math'
import { warp, weft } from './fibre'
import { random } from './markings'
import { flow, girth } from './parting'
import { mix, paint, Surface, tau, V, type Point } from './surface'

const { abs, cos, floor, max, PI, round, sin } = Math

export const stations = 13
export const length = 0.286
const course = (length * 1000) / stations
const chestnut = [0x5f3c30, 0x694434, 0x724b38, 0x56362b]
const sunlit = [0x6f4735, 0x805542, 0x603d31, 0x784e3a, 0x8c6048, 0x654133]
const brim = 38
const rows = 16
const spread = (v: number) => 0.955 * v ** 1.3

function rise(t: number, y: number) {
  const body = 4 + 5 * ramp(34, 92, y)
  const root = -0.7 + 1.5 * ramp(0, 0.05, t) + (body - 0.8) * ramp(0.01, 0.3, t)
  return root - 0.6 * ramp(0.5, 0.78, t) + 8.5 * ramp(0.74, 1, t)
}

function dress(out: Surface, from: number, uv: (i: number) => [number, number]) {
  for (let i = from; i < out.positions.length / 3; i++) {
    const [u, v] = uv(i - from)
    out.uv[2 * i] = u
    out.uv[2 * i + 1] = v
  }
}

function cap(out: Surface, next: () => number) {
  const locks = Array.from({ length: 58 }, () => ({
    width: 0.6 + 0.8 * next(),
    height: 0.5 + 0.8 * next(),
    start: 0.004 * next(),
    hue: chestnut[floor(next() * 4)],
    tone: 0.92 + 0.16 * next(),
  }))
  const whole = locks.reduce((sum, { width }) => sum + width, 0)
  const profile = [
    [0, -0.6, 0.002, 0.86],
    [0.34, 0.8, 0, 1.04],
    [0.7, 0.62, 0.001, 1],
  ]
  const columns = locks.length * profile.length
  const shares: number[] = []
  let at = 0
  for (const { width } of locks) {
    for (const [side] of profile) shares.push((2 * (at + side * width)) / whole - 1)
    at += width
  }
  shares.push(1)
  const lines = shares.map((share) => flow(share))
  out.grid(columns, rows, (u, v) => {
    const i = round(u * columns) % columns,
      lock = locks[floor(i / 3)],
      [, ridge, inset, shade] = profile[i % 3]
    const base = spread(v)
    const t = base + (1 - base) ** 6 * (lock.start + inset)
    const line = lines[round(u * columns)]
    const { y } = line(t, 0)
    const p = line(
      t,
      rise(base, y) + ridge * lock.height * ramp(0.02, 0.11, base) * (1 - 0.5 * ramp(0.6, 1, base)),
    )
    const root = 0.58 + 0.42 * ramp(0, 0.2, base) - 0.2 * ramp(0.74, 0.98, base)
    return out.point(V(p.x, p.y, p.z), paint(lock.hue, root * lock.tone * shade))
  })
  dress(out, 0, (i) => [
    ((shares[i % (columns + 1)] + 1) / 2) * round(girth / weft),
    spread(floor(i / (columns + 1)) / rows) * 0.8,
  ])
}

function ribbon(
  out: Surface,
  points: number,
  sample: (f: number) => { at: Point; half: number },
  hue: number,
  gain: number,
) {
  const start = out.positions.length / 3
  let before: number[] = []
  for (let j = 0; j <= points; j++) {
    const { at, half } = sample(j / points)
    const row = [-1, 1].map((side) => out.point(V(at[0], at[1] + side * half, at[2]), paint(hue, gain)))
    if (j) out.join(before, row, false, false)
    before = row
  }
  dress(out, start, (i) => [0.3 + (i % 2) * 0.012, 0.1 + floor(i / 2) * 0.03])
}

function strays(out: Surface, next: () => number) {
  for (let i = 0; i < 34; i++) {
    const s = i % 2 ? 1 : -1
    const share = s * (i < 20 ? mix(0.38, 0.72, next()) : i < 28 ? mix(0.72, 1, next()) : 0.2 * next())
    const drift = 0.06 * (next() - 0.5),
      reach = 0.1 + 0.24 * next(),
      loft = 0.8 + 2.4 * next()
    ribbon(
      out,
      6,
      (f) => {
        const line = flow(share + drift * f * f)
        const { y } = line(reach * f, 0)
        const p = line(
          reach * f,
          0.1 + loft * sin(PI * 0.8 * f) + (rise(reach * f, y) + 0.8) * ramp(0, 0.4, f),
        )
        return { at: [p.x, p.y, p.z], half: 0.13 * (1 - 0.8 * f * f) }
      },
      sunlit[i % 6],
      0.9,
    )
  }
}

function tail(out: Surface, next: () => number) {
  const place: number[] = []
  const sweep = (
    path: Point[],
    radii: number[],
    hue: number,
    flat: number,
    normal: [number, number],
    n: number,
  ) => {
    const start = out.positions.length / 3
    out.sweep(path, radii, hue, flat, V(normal[0], 0, normal[1]), n)
    const at = next(),
      wide = (4 * max(...radii)) / weft
    dress(out, start, (i) => [at + (abs(2 * (i % n) - n) / n) * wide, (floor(i / n) * course) / warp])
    for (let i = start; i < out.positions.length / 3; i++) {
      const j = floor((i - start) / n)
      const shade = 0.66 + 0.34 * ramp(0, 3.4, j) + 0.16 * ramp(6, stations, j)
      for (let c = 0; c < 3; c++) out.colors[3 * i + c] *= shade
      place.push(j)
    }
  }
  const half = (t: number) => 8.4 + 10.2 * ramp(0.02, 0.3, t) - 12.4 * ramp(0.42, 1, t)
  const deep = (t: number) => 8 + 4.6 * ramp(0.02, 0.28, t) - 7.4 * ramp(0.44, 1, t)
  const spine = Array.from({ length: stations }, (_, j): Point => [0, -j * course, 0])
  sweep(
    spine,
    spine.map((_, j) => 0.78 * half(j / stations)),
    0x4e2f25,
    0.72,
    [0, 1],
    8,
  )
  for (let i = 0; i < 40; i++) {
    const outer = i < 30
    const angle = outer ? (i + 0.4 * next()) * (tau / 30) : i * 2.4
    const depth = outer ? 0.84 + 0.13 * next() : 0.4 + 0.25 * next()
    const end = round(mix(outer ? 9 : 11, stations, next()))
    const curl = 5.5 + next() * 2,
      phase = next() * 6.3,
      sway = 0.42 + 0.3 * next()
    const path = Array.from({ length: end + 1 }, (_, j): Point => {
      const t = j / stations
      const a = angle + sway * t * sin(phase + t * 3)
      const loose = 1 + 0.3 * ramp(0.45, 1, t) * sin(phase * 3)
      return [
        cos(a) * half(t) * depth * loose + 1.9 * t * sin(curl * t + phase),
        -j * course + (j === end ? 9 * next() - 3 : 0),
        sin(a) * deep(t) * depth * loose + 1.1 * t * cos(curl * t + phase),
      ]
    })
    const width = outer ? 2.4 + 1.1 * next() : 3.2
    sweep(
      path,
      path.map((_, j) => width * mix(0.8, 1.35, ramp(0, 3, j)) * (1 - ramp(end * 0.5, end + 0.2, j)) + 0.08),
      sunlit[floor(next() * 6)],
      0.42,
      [cos(angle), sin(angle)],
      4,
    )
  }
  const band = [-7, -5.6, -2.4, 1.4, 4.6, 5.8]
  const ring = [9.6, 11.2, 11.9, 11.9, 11.1, 9.4]
  const start = out.positions.length / 3
  out.grid(
    20,
    band.length - 1,
    (u, v) => {
      const j = round(v * (band.length - 1)),
        a = u * tau
      const r = ring[j] + 0.35 * cos(a * 10)
      place.push(0)
      return out.point(
        V(cos(a) * r, band[j] - 3, sin(a) * r * 0.96),
        paint(0x33272a, 0.8 + 0.3 * cos(a * 10)),
      )
    },
    false,
    true,
  )
  dress(out, start, (i) => [floor(i / 20) * 0.02, (i % 20) / 60])
  return Uint8Array.from(place)
}

export function mane() {
  const next = random(90127)
  const out = new Surface()
  cap(out, next)
  strays(out, next)
  const first = out.positions.length / 3,
    grown = out.faces
  out.faces = []
  const place = tail(out, next)
  const shown = out.faces,
    hidden: number[] = []
  for (let i = 0; i < grown.length; i += 3) {
    const face = grown.slice(i, i + 3)
    const under = face.every((k) => out.positions[3 * k + 1] > brim)
    for (const k of face) (under ? hidden : shown).push(k)
  }
  out.faces = [...shown, ...hidden]
  const geometry = out.geometry()
  const rest = geometry.attributes.position.array.slice(first * 3)
  for (let i = 0; i < place.length; i++) rest[3 * i + 1] += place[i] * course
  return {
    geometry,
    first,
    place,
    rest,
    normals: geometry.attributes.normal.array.slice(first * 3),
    masked: shown.length,
  }
}
