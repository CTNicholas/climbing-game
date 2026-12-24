import { clamp, mix, ramp } from '../../../core/math'
import { bell } from './surface'

const { abs, atan2, cos, exp, floor, hypot, max, min, PI, sign, sin, sqrt } = Math

type Knots = readonly (readonly number[])[]

function spline(knots: Knots, column = 1) {
  const n = knots.length
  const bend = new Float64Array(n),
    work = new Float64Array(n)
  const x = (i: number) => knots[i][0],
    y = (i: number) => knots[i][column]
  for (let i = 1; i < n - 1; i++) {
    const share = (x(i) - x(i - 1)) / (x(i + 1) - x(i - 1)),
      p = share * bend[i - 1] + 2
    const turn = (y(i + 1) - y(i)) / (x(i + 1) - x(i)) - (y(i) - y(i - 1)) / (x(i) - x(i - 1))
    bend[i] = (share - 1) / p
    work[i] = ((6 * turn) / (x(i + 1) - x(i - 1)) - share * work[i - 1]) / p
  }
  for (let i = n - 2; i >= 0; i--) bend[i] = bend[i] * bend[i + 1] + work[i]
  return (at: number) => {
    let k = 1
    while (k < n - 1 && x(k) < at) k++
    const h = x(k) - x(k - 1),
      a = clamp((x(k) - at) / h),
      b = 1 - a
    return a * y(k - 1) + b * y(k) + (((a ** 3 - a) * bend[k - 1] + (b ** 3 - b) * bend[k]) * h * h) / 6
  }
}

function table(from: number, to: number, step: number, sample: (x: number) => number) {
  const last = Math.round((to - from) / step)
  const values = Float32Array.from({ length: last + 2 }, (_, i) => sample(from + i * step))
  return (x: number) => {
    const f = clamp((x - from) / step, 0, last)
    const i = floor(f)
    return values[i] + (values[i + 1] - values[i]) * (f - i)
  }
}

function fuse(a: number, b: number, k: number) {
  const h = max(0, k - abs(a - b))
  return max(a, b) + (h * h) / (4 * k)
}

const chin = -111
const crown = 105
const loft = [
  [-111, 0.4, -64.4, -63.6, 2],
  [-110.7, 3.8, -69, -58, 2],
  [-110, 7.4, -74, -52, 2],
  [-108.6, 11.6, -79, -45, 2],
  [-106.2, 16.4, -83.4, -36, 2],
  [-102.6, 22.2, -86.8, -25, 2.05],
  [-98, 28.6, -88.2, -12, 2.1],
  [-92, 35.6, -88, 4, 2.1],
  [-85, 42, -87.2, 20, 2.1],
  [-78, 47.4, -87.6, 36, 2.1],
  [-70, 52.2, -88.2, 54, 2.15],
  [-62, 56.4, -88, 69, 2.25],
  [-53, 60.5, -86.8, 81, 2.4],
  [-43, 64, -85, 90, 2.55],
  [-33, 66.6, -83.6, 95, 2.65],
  [-22, 68.4, -83, 98, 2.7],
  [-12, 69.6, -83, 100, 2.7],
  [-2, 70.4, -84.2, 102, 2.55],
  [8, 71.2, -87.2, 102, 2.35],
  [18, 72, -89.2, 102, 2.2],
  [30, 73, -89.4, 101.5, 2.12],
  [44, 73, -85.8, 99, 2.15],
  [60, 68, -76.5, 91.5, 2.1],
  [77, 57.5, -62, 78, 2],
  [92, 40.5, -42, 57, 2],
  [101, 22, -19, 33, 2],
  [105, 1.5, 2, 6, 2],
]
const [girth, face, nape, square] = [1, 2, 3, 4].map((column) =>
  table(chin, crown, 0.25, spline(loft, column)),
)

const dorsum = table(
  -60,
  14,
  0.25,
  spline([
    [-60, 0],
    [-56.6, 0.4],
    [-54.4, 2],
    [-52.4, 6.2],
    [-50.3, 12.8],
    [-48, 18.7],
    [-45.4, 22.1],
    [-42.2, 23.2],
    [-38, 22],
    [-33, 19.3],
    [-26, 15.2],
    [-18, 11],
    [-10, 7],
    [-4, 3.9],
    [0, 1.8],
    [3, 0.8],
    [8, 0.1],
    [14, 0],
  ]),
)
const flank = table(
  -60,
  14,
  0.25,
  spline([
    [-60, 13],
    [-51, 15.4],
    [-44, 16.6],
    [-36, 16.2],
    [-28, 15.2],
    [-18, 13.6],
    [-8, 11.6],
    [0, 10.4],
    [14, 10],
  ]),
)

export const pupil = [31.2, -5.9]
export const inner = 16.2
export const outer = 45.8
const across = (a: number) => clamp((a - inner) / (outer - inner))
const canthi = (t: number) => mix(-8, -4.7, t)
export const upperLid = table(0, 80, 0.1, (a) => {
  const t = across(a)
  return canthi(t) + 12.7 * t ** 0.6 * (1 - t) ** 0.85
})
export const lowerLid = table(0, 80, 0.1, (a) => {
  const t = across(a)
  return canthi(t) - 13.6 * t ** 0.8 * (1 - t) ** 0.62
})
const crease = table(0, 80, 0.1, (a) => {
  const t = clamp((a - 14.5) / 34)
  return mix(-6.2, -3.6, t) + 7.7 * sin(PI * t ** 0.9) ** 0.8
})

export const mouth = 24
export const bow = table(
  0,
  40,
  0.1,
  (a) => -62.8 - 1.3 * bell(a / 3) - 6.4 * (max(0, a - 4.4) / 19.6) ** 1.45,
)
export const parting = table(0, 40, 0.1, (a) => -70.4 - 0.8 * bell(a / 5.6) + 1.5 * (a / mouth) ** 3)
export const pout = table(0, 40, 0.1, (a) => -79.9 + 11 * min(1.4, a / mouth) ** 2.4)
const upperLip = table(
  0,
  2,
  0.02,
  spline([
    [0, 1.9],
    [0.1, 3],
    [0.32, 3.8],
    [0.7, 2.8],
    [1, 1.1],
    [1.25, 0.35],
    [1.6, 0],
    [2, 0],
  ]),
)
const lowerLip = table(
  0,
  2,
  0.02,
  spline([
    [0, 1.9],
    [0.1, 3.4],
    [0.34, 4.9],
    [0.68, 4.4],
    [1, 1.7],
    [1.2, 0.5],
    [1.5, 0],
    [2, 0],
  ]),
)

export function nostril(a: number, y: number) {
  const u = a - 6,
    v = y + 50.3
  const reach = hypot((u * 0.97 + v * 0.24) / 2.7, (v * 0.97 - u * 0.24) / 1.25)
  return ramp(1.35, 0.5, reach)
}

function nose(h: number, x: number, a: number, y: number) {
  const ridge = sqrt(a * a + 2.6) - 1.61
  h += dorsum(y) * exp(-(((1.58 * ridge) / flank(y)) ** mix(1.9, 2.7, ramp(-28, -44, y))))
  h += 1.5 * bell(x / 5.6) * bell((y + 42.4) / 5)
  const u = a - 11 + 0.24 * (y + 45.6),
    v = y + 45.6
  const wing = hypot(u / 4.2, v / 5.6)
  h += 4.6 * exp(-(wing ** 2.8)) - 0.7 * bell((wing - 1.52) / 0.36) * ramp(-34, -40, -a - y - 70)
  return h - 4.6 * nostril(a, y)
}

function eye(h: number, a: number, y: number) {
  const top = upperLid(a),
    bottom = lowerLid(a),
    fold = crease(a)
  const dx = a - pupil[0],
    dy = y - pupil[1]
  const sag = 0.55 * clamp(bottom - y, 0, 9)
  const d = (dx / ((dx > 0 ? 15 : 15.6) - sag)) ** 2 + ((max(y, bottom) - pupil[1]) / 13) ** 2
  const globe = 68.7 + 11 * (sqrt(max(0, 1 - d) + 0.006) - 1.3 * max(0, d - 1))
  const span = sin(PI * clamp((a - 13.5) / 36)) ** 0.6
  const proud = globe + mix(1.5, 1, ramp(-5, -10, y)) - 1.2 * ramp(38, 47, a) - h
  let lid = h + fuse(0, proud, 2.2) * bell(max(0, bottom - y) / 5.5)
  lid += span * (0.75 * bell((y - fold - 2.7) / 2.3) - 1.05 * bell((y - fold) / 0.85))
  const pouch = span * ramp(outer + 1, outer - 7, a)
  lid += pouch * (0.45 * bell((y - bottom + 2.2) / 1.8) - 0.2 * bell((y - bottom + 6.5) / 2.2))
  const inside = min(top - y, y - bottom)
  const slit = ramp(inner - 0.2, inner + 1, a) * ramp(outer + 0.2, outer - 1, a)
  if (inside < -0.3 || !slit) return lid
  const cornea = 0.8 * max(0, 1 - (dx * dx + dy * dy) / 40)
  const wet = 1.5 * bell((a - 17.8) / 1.7) * bell((y + 7.7) / 1.8)
  return mix(lid, globe + cornea + wet, slit * ramp(-0.2, top - y < y - bottom ? 0.35 : 0.8, inside))
}

function lips(h: number, a: number, y: number) {
  const line = parting(a)
  const taper = max(0, 1 - (a / mouth) ** 2) ** 0.85
  const upper = y > line
  const edge = upper ? bow(a) : pout(a)
  const full = abs(y - line) / max(0.6, abs(edge - line))
  h += taper * (upper ? upperLip : lowerLip)(clamp(full, 0, 2))
  h += 0.25 * taper * bell((y - edge) / 0.8)
  h -= 1.7 * bell((y - line) / 0.42) * ramp(27, 15, a)
  return h - 0.9 * bell((a - 25) / 3.2) * bell((y - line) / 3.6)
}

export const aside = (x: number) => sqrt(x * x + 1.4)

function relief(h: number, x: number, y: number) {
  const a = aside(x)
  h += 1.5 * bell((a - 27) / 18) * bell((y - 11) / 8) + 0.7 * bell(x / 12) * bell((y - 12) / 8)
  h -= 7 * bell((a - 17.5) / 8) * bell((y + 5.5) / 8.5) + 0.7 * bell((a - 48) / 9) * bell((y + 3) / 7)
  h -= 3 * bell((a - 31) / 13) * bell((y - 3.5) / 4.8) + 1.4 * bell((a - 61) / 11) * bell((y - 10) / 16)

  const trough = (a - 17) * 0.824 - (y + 13) * 0.566
  h -= 0.55 * bell(((a - 17) * 0.566 + (y + 13) * 0.824) / 2.9) * ramp(-4, 3, trough) * ramp(22, 7, trough)
  h += 1.7 * bell((a - 33) / 13) * bell((y + 17) / 6.5)
  const u = (a - 45) * 0.9 + (y + 25) * 0.436,
    v = (y + 25) * 0.9 - (a - 45) * 0.436
  h += 2.9 * bell(u / 21) * bell(v / 12) + 2.9 * bell((a - 33) / 14) * bell((y + 36) / 14)
  h -= 1.7 * bell((a - 50) / 12) * bell((y + 52) / 13)
  h += 0.8 * bell((a - 40) / 14) * bell((y + 60) / 14)

  const smile = (a - 16.5) * 0.461 - (y + 44) * 0.887,
    away = (a - 16.5) * 0.887 + (y + 44) * 0.461
  h += (0.3 * bell((away - 5) / 4.5) - 0.7 * bell(away / 2.8)) * ramp(-3, 7, smile) * ramp(29, 12, smile)

  h += 4.8 * bell(x / 22) * bell((y + 67) / 15) + 4.6 * bell(x / 14) * bell((y + 98) / 9.5)
  h -= 1.7 * bell(x / 15) * bell((y + 86) / 4.8)
  const philtrum = ramp(-51, -55, y) * ramp(-64, -60, y)
  h += philtrum * (0.35 * bell((a - 4.6) / 2.2) - 0.7 * bell(x / 2.6))

  if (a < 27 && y < 14 && y > -60) h = nose(h, x, a, y)
  if (a > 11 && a < 54 && y < 12 && y > -22) h = eye(h, a, y)
  if (a < 31 && y < -54 && y > -88) h = lips(h, a, y)
  return h
}

export function column(u: number) {
  const s = 2 * u - 1
  return (PI / 180) * s * (60 + 120 * abs(s) ** 5.7)
}

const rows = [
  [0, chin],
  [0.08, -102],
  [0.16, -86],
  [0.34, -60],
  [0.5, -36],
  [0.6, -16],
  [0.82, 8],
  [0.91, 24],
  [0.96, 42],
  [1, crown],
]
export function level(v: number) {
  let k = 1
  while (k < rows.length - 1 && rows[k][0] < v) k++
  const slope = (i: number) => (rows[i + 1][1] - rows[i][1]) / (rows[i + 1][0] - rows[i][0])
  const tangent = (i: number) => {
    if (!i) return slope(0)
    if (i === rows.length - 1) return slope(i - 1)
    const a = slope(i - 1),
      b = slope(i)
    return (2 * a * b) / (a + b)
  }
  const [from, y0] = rows[k - 1],
    [to, y1] = rows[k]
  const h = to - from,
    t = (v - from) / h
  const s = t * t * (3 - 2 * t)
  return mix(y0, y1, s) + h * t * (1 - t) * ((1 - t) * tangent(k - 1) - t * tangent(k))
}

const spot = { x: 0, y: 0, z: 0, east: 0, north: 0 }
const lean = (y: number) => 0.45 * bell((y + 52) / 26)
const tilt = (x: number, y: number) => mix(-0.15, 0.35, ramp(-14, 14, x)) * bell((y - 4) / 14)

export function sculpt(angle: number, y: number, lift = 0) {
  const s = sin(angle),
    c = cos(angle)
  const front = face(y),
    back = nape(y),
    middle = (front + back) / 2
  const power = c > 0 ? square(y) : 2
  const q = (abs(s) ** power + abs(c) ** power) ** (-1 / power)
  const plain = girth(y) * s * q
  const base = (c > 0 ? middle - front : back - middle) * c * q - middle
  let x = plain,
    h = base
  spot.east = plain - lean(y)
  spot.north = y - tilt(plain, y)
  if (c > 0) {
    const push = (relief(base, spot.east, spot.north) - base) * ramp(0, 0.3, c) + lift
    const turn = 1.2 * ramp(26, 72, abs(plain))
    x += sign(s) * push * sin(turn)
    h += push * cos(turn)
  } else {
    x += lift * s
    h += lift * c
  }
  spot.x = x
  spot.y = y
  spot.z = -h
  return spot
}

const hub = [0, 18, 8]
export const bearing = (x: number, y: number, z: number) => {
  const front = face(y),
    back = nape(y)
  return atan2(abs(x) / girth(y), (front + back - 2 * z) / (back - front))
}

export function scalp(x: number, y: number, z: number, lift = 0) {
  const length = hypot(x, y - hub[1], z - hub[2]) || 1
  const dx = x / length,
    dy = (y - hub[1]) / length,
    dz = (z - hub[2]) / length
  let near = 20,
    far = 150
  for (let i = 0; i < 18; i++) {
    const t = (near + far) / 2
    const high = hub[1] + t * dy
    const front = face(high),
      back = nape(high),
      depth = (2 * (hub[2] + t * dz) - front - back) / (back - front)
    const power = depth < 0 ? square(high) : 2
    const out = high >= crown || (t * abs(dx)) / girth(high) > 1 || abs(depth) > 1
    if (out || ((t * abs(dx)) / girth(high)) ** power + abs(depth) ** power > 1) far = t
    else near = t
  }
  spot.x = (near + lift) * dx
  spot.y = hub[1] + (near + lift) * dy
  spot.z = hub[2] + (near + lift) * dz
  return spot
}

export function onFace(east: number, north: number, lift = 0) {
  const x = east + lean(north),
    y = north + tilt(east, north)
  let near = 0,
    far = PI / 2
  const width = girth(y),
    power = square(y)
  for (let i = 0; i < 20; i++) {
    const angle = (near + far) / 2
    const s = sin(angle)
    if (width * s * (s ** power + cos(angle) ** power) ** (-1 / power) < abs(x)) near = angle
    else far = angle
  }
  return sculpt(sign(x) * near, y, lift)
}
