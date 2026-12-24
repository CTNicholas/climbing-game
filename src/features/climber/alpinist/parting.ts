import { mix, ramp } from '../../../core/math'
import { random, Patch } from './markings'
import { bearing, scalp } from './sculpt'

const { abs, cos, hypot, log, max, min, PI, sin } = Math

export const tie = [0, -63, 83]

const edge = [
  [0, -79, 66, 0, -74, 80, 0],
  [25, -75, 60, 13, -71, 80, 10],
  [47, -61, 40, 32, -61, 74, 50],
  [60, -36, 33, 50, -42, 70, 84],
  [67, -9, 27, 64, -14, 66, 90],
  [70, 7, 9, 78, 8, 52, 78],
  [69.5, 5, -6, 84, 22, 42, 66],
  [68.6, 3, -16, 86, 28, 34, 52],
  [67.6, 6, -25, 88, 38, 28, 50],
  [66.3, 14, -34, 88, 52, 24, 52],
  [63, 28, -46, 84, 70, 24, 54],
  [54, 43, -61, 76, 96, 24, 36],
  [38, 56, -70, 54, 124, 20, 20],
  [19, 63, -74, 28, 142, 18, 8],
  [0, 65, -75, 0, 148, 18, 0],
]

const reach = [0]
for (let i = 1; i < edge.length; i++) {
  const [a, b] = [edge[i - 1], edge[i]]
  reach.push(reach[i - 1] + hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]))
}
const half = reach[reach.length - 1]
export const girth = 2 * half

const knot = new Float32Array(7)
function along(share: number) {
  const at = abs(share) * half
  let i = 1
  while (i < edge.length - 1 && reach[i] < at) i++
  const t = min(1, (at - reach[i - 1]) / (reach[i] - reach[i - 1]))
  const a = edge[max(0, i - 2)],
    b = edge[i - 1],
    c = edge[i],
    d = edge[min(edge.length - 1, i + 1)]
  for (let k = 0; k < 7; k++) {
    knot[k] =
      b[k] +
      0.5 *
        t *
        (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])))
  }
  if (share < 0) {
    knot[0] *= -1
    knot[3] *= -1
  }
  return knot
}

export function flow(share: number) {
  const k = along(share)
  const { x, y, z } = scalp(k[0], k[1], k[2])
  const [, , , mx, my, mz] = k
  return (t: number, lift: number) => {
    const a = (1 - t) ** 2,
      b = 2 * t * (1 - t),
      c = t * t
    return scalp(a * x + b * mx + c * tie[0], a * y + b * my + c * tie[1], a * z + b * mz + c * tie[2], lift)
  }
}

const steps = 180
const low = new Float32Array(steps + 1)
for (let i = 0, s = 1; i <= steps; i++) {
  for (; s > 0; s -= 0.002) {
    const k = along(s)
    if (bearing(k[0], k[1], k[2]) >= (PI * i) / steps) break
  }
  low[i] = along(max(0, s))[1]
}

export function covered(angle: number, y: number) {
  const at = (min(PI, abs(angle)) * steps) / PI,
    i = min(steps - 1, Math.floor(at))
  return ramp(-1.5, 3.5, y - mix(low[i], low[i + 1], at - i))
}

export function* fringe() {
  const next = random(27109)
  const patch = new Patch(0, -92, 920, 680, 4)
  for (let i = 0; i < 5200; i++) {
    if (i % 100 === 0) yield
    const k = along(i < 700 ? mix(0.47, 0.6, next()) : next())
    const angle = bearing(k[0], k[1], k[2])
    const way = (PI / 180) * k[6],
      out = i < 700 ? 15 * next() ** 1.5 : -2.7 * log(1 - 0.97 * next()) - 5
    const down = i < 700 ? 0.35 * way : way
    let x = 70 * angle - out * sin(down),
      y = k[1] - out * cos(down),
      turn = way + 0.55 * (next() - 0.5)
    const length = (5 + 10 * next()) * (1 - 0.4 * ramp(1, 6, out)),
      dabs = Math.ceil(length / 0.3)
    const weight = 0.07 + 0.05 * next(),
      ink = (0.3 + 0.5 * next()) * (1 - 0.5 * ramp(0, i < 700 ? 14 : 7, out)),
      curl = (0.5 * (next() - 0.5)) / dabs
    for (let j = 0; j < dabs; j++) {
      const f = j / dabs
      patch.dab(x, y, weight * (1 - 0.6 * f), ink * (1 - 0.7 * f ** 3))
      x += 0.3 * sin(turn)
      y += 0.3 * cos(turn)
      turn += curl
    }
  }
  return (angle: number, y: number) => patch.at(70 * abs(angle), y)
}
