import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, mix } from '../../core/math'
import type { RockHeight } from '../../core/rig'
import { bookPlates } from './book'
import { glassPlates } from './glass'
import type { BakedFace } from './pillar'
import { seamPlates } from './seam'
import { switchbackPlates } from './switchback'

export type Break = [x: number, y: number, angle: number, width: number, skirt: number, lift: number]

const breaks: Break[] = [
  [-1.27, -0.19, 0.23, 0.85, 0.4, 0.059],
  [-1.38, 0.245, -0.19, 0.47, 0.24, 0.031],
  [-0.93, 0.58, 0.31, 0.64, 0.4, 0.036],
  [-1.12, 0.91, 0.17, 0.47, 0.21, 0.064],
  [-1.6, 1.28, 0.66, 0.53, 0.25, 0.038],
  [-0.87, 1.43, 1.08, 0.53, 0.32, 0.046],
  [-1.12, 1.79, -0.21, 0.76, 0.38, 0.038],
  [-1.47, 2.07, 0.32, 0.41, 0.32, 0.027],
  [-0.84, 2.24, 0.33, 0.44, 0.26, 0.036],
  [-1.18, 2.52, -0.13, 0.61, 0.19, 0.043],
  [-1.37, 2.84, 0.87, 0.52, 0.36, 0.043],
  [-0.9, 3.37, -0.09, 0.53, 0.26, 0.046],
  [-1.45, 3.51, -0.29, 0.82, 0.42, 0.063],
  [-0.94, 3.82, 0.43, 0.56, 0.29, 0.039],
  [-0.69, 4.09, -0.21, 0.32, 0.11, 0.024],
  [-1.13, 4.49, 0.13, 0.94, 0.35, 0.062],
  [0.11, -0.23, -0.29, 0.73, 0.28, 0.052],
  [0.38, 0.3, 0.23, 0.44, 0.22, 0.028],
  [-0.32, 0.47, -0.2, 0.41, 0.26, 0.036],
  [0.52, 0.7, 0.33, 0.59, 0.31, 0.047],
  [0.04, 0.81, 1.12, 0.52, 0.21, 0.029],
  [-0.21, 1.04, 0.12, 0.32, 0.17, 0.036],
  [0.46, 1.16, -0.22, 0.45, 0.17, 0.034],
  [0.61, 1.45, -0.18, 0.37, 0.11, 0.029],
  [0.16, 1.615, -0.22, 0.49, 0.28, 0.029],
  [-0.17, 1.96, 0.17, 0.38, 0.15, 0.034],
  [0.57, 1.93, -0.16, 0.58, 0.27, 0.043],
  [0.15, 2.26, -0.18, 0.66, 0.23, 0.041],
  [0.55, 2.53, -0.97, 0.59, 0.29, 0.045],
  [-0.03, 2.68, 0.22, 0.44, 0.22, 0.038],
  [-0.15, 3.04, -0.1, 0.41, 0.32, 0.031],
  [0.54, 3.06, 0.26, 0.36, 0.16, 0.022],
  [0.36, 3.43, -0.13, 0.82, 0.31, 0.049],
  [0.09, 3.83, 0.18, 0.46, 0.25, 0.035],
  [0.53, 4.18, 0.4, 0.39, 0.25, 0.043],
  [0.14, 4.52, -0.07, 0.93, 0.38, 0.057],
]

const riftBreaks: Break[] = [
  [-1.34, -0.25, 0.16, 0.74, 0.37, 0.059],
  [-1.47, 0.263, -0.19, 0.43, 0.23, 0.029],
  [-1.02, 0.83, 0.29, 0.62, 0.28, 0.043],
  [-1.48, 1.199, -0.19, 0.42, 0.39, 0.036],
  [-1.184, 1.793, -0.2, 0.57, 0.24, 0.034],
  [-1.366, 2.215, 1.017, 0.41, 0.14, 0.021],
  [-1.071, 2.519, -0.18, 0.71, 0.36, 0.049],
  [-0.803, 2.898, 0.48, 0.36, 0.11, 0.029],
  [-1.327, 3.34, -0.21, 0.62, 0.22, 0.05],
  [-1.043, 3.773, 0.39, 0.58, 0.32, 0.043],
  [-1.12, 4.487, 0.17, 0.93, 0.33, 0.061],
  [-0.35, 0.46, -0.19, 0.34, 0.17, 0.041],
  [0.082, 0.802, 1.16, 0.65, 0.2, 0.039],
  [0.481, 1.16, -0.19, 0.39, 0.23, 0.03],
  [0.192, 1.608, -0.22, 0.328, 0.104, 0.027],
  [-0.145, 1.975, 0.15, 0.49, 0.27, 0.046],
  [0.578, 2.304, -0.38, 0.31, 0.167, 0.042],
  [0.005, 2.674, 0.16, 0.41, 0.149, 0.028],
  [0.647, 2.681, 0.27, 0.39, 0.26, 0.025],
  [0.429, 3.416, -0.137, 0.594, 0.34, 0.063],
  [0.016, 3.805, 0.19, 0.386, 0.14, 0.029],
  [0.608, 3.98, 0.972, 0.543, 0.23, 0.049],
  [0.118, 4.499, -0.108, 0.764, 0.31, 0.057],
  [-1.357, 2.937, 0.321, 0.37, 0.227, 0.038],
  [-1.272, 4.034, -0.291, 0.321, 0.165, 0.042],
]

const diorite: Break[] = [
  [-1.178, 0.613, 0.19, 0.192, 0.117, 0.037],
  [-1.241, 0.484, -0.09, 0.077, 0.062, 0.021],
  [-1.166, 2.086, -0.23, 0.173, 0.113, 0.041],
  [-0.972, 3.114, 0.074, 0.118, 0.104, 0.027],
  [-0.63, 4.031, -0.12, 0.195, 0.169, 0.057],
  [-0.701, 4.091, 0.417, 0.067, 0.052, 0.016],
  [0.445, 0.671, 0.173, 0.205, 0.139, 0.044],
  [-0.123, 1.247, -0.07, 0.129, 0.087, 0.023],
  [0.31, 2.145, -0.23, 0.188, 0.131, 0.052],
  [0.2, 2.102, -0.35, 0.082, 0.071, 0.021],
  [0.158, 3.04, 0.122, 0.227, 0.178, 0.058],
  [0.79, 3.255, -0.23, 0.119, 0.091, 0.029],
  [0.076, 4.088, 0.142, 0.179, 0.114, 0.039],
]

const sundial: Break[] = [
  [-1.374, 0.592, -0.11, 0.32, 0.21, 0.031],
  [-0.856, 1.234, -0.31, 0.39, 0.23, 0.026],
  [-1.299, 2.132, 0.31, 0.357, 0.181, 0.042],
  [-0.91, 2.49, -0.24, 0.41, 0.197, 0.031],
  [-1.241, 2.956, 0.37, 0.52, 0.228, 0.028],
  [-1.194, 4.041, -0.17, 0.263, 0.183, 0.046],
  [-1.149, 4.504, 0.19, 0.634, 0.283, 0.052],
  [-0.284, 0.431, -0.427, 0.392, 0.29, 0.051],
  [0.414, 0.623, 0.349, 0.369, 0.249, 0.039],
  [0.399, 1.981, -0.283, 0.41, 0.211, 0.038],
  [-0.106, 2.232, 0.221, 0.226, 0.173, 0.034],
  [0.09, 3.067, -0.381, 0.301, 0.27, 0.027],
  [0.29, 3.427, 0.17, 0.602, 0.258, 0.049],
  [0.023, 4.501, -0.138, 0.767, 0.337, 0.064],
]

const needle: Break[] = [
  [-0.893, 0.79, -0.224, 0.323, 0.178, 0.038],
  [-1.305, 1.192, 0.43, 0.467, 0.12, 0.035],
  [-0.828, 2.327, -0.317, 0.32, 0.291, 0.042],
  [-1.314, 2.947, -0.314, 0.26, 0.14, 0.038],
  [-1.236, 4.016, 0.2, 0.232, 0.185, 0.029],
  [-1.051, 4.454, -0.137, 0.67, 0.28, 0.048],
  [-0.355, 0.496, 0.33, 0.236, 0.14, 0.039],
  [-0.118, 1.077, 0.427, 0.262, 0.187, 0.032],
  [0.409, 1.942, -0.343, 0.292, 0.272, 0.037],
  [0.094, 2.348, 0.277, 0.237, 0.133, 0.029],
  [-0.089, 3.063, 0.356, 0.176, 0.096, 0.021],
  [0.438, 3.441, -0.219, 0.337, 0.229, 0.046],
  [0.133, 4.499, 0.184, 0.668, 0.201, 0.055],
  [0.048, 4.086, -0.32, 0.268, 0.165, 0.036],
  [0.427, 4.182, 0.244, 0.355, 0.205, 0.036],
  [-0.947, 2.968, -0.197, 0.211, 0.151, 0.027],
]

const fields = {
  pillar: breaks,
  rift: riftBreaks,
  sundial,
  needle,
  switchback: switchbackPlates,
  glass: glassPlates,
  book: bookPlates,
  seam: seamPlates,
}

export function exfoliate(blade: BufferGeometry, base: RockHeight, face: BakedFace) {
  const points: number[] = [],
    stone: number[] = [],
    interior: number[] = [],
    lips: number[] = [],
    index: number[] = []
  let seed = 981427
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  function plate(
    cx: number,
    cy: number,
    angle: number,
    width: number,
    skirt: number,
    rise: number,
    knob = false,
  ) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const steps = Math.ceil(width / 0.014),
      down = Math.ceil(skirt / 0.023)
    const chipped = face !== 'pillar' && !knob
    const stride = down + 10
    const block = clamp((width - 0.13) / 0.21)
    const shear = (random() - 0.5) * (knob ? 0.42 : 0.83)
    const peak = 0.18 + random() * 0.64
    const cuts = Array.from({ length: 7 }, () => random() - 0.5)
    const origin = points.length / 3
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const u = (t - 0.5) * width
      const n = Math.min(4, Math.floor(t * 5))
      const crack = mix(cuts[n], cuts[n + 1], t * 5 - n)
      const end = clamp(Math.min(t * 6, (1 - t) * 4.1))
      const taper = Math.abs(t * 2 - 1)
      const edge = knob
        ? width * (0.032 * crack - 0.27 * taper ** 2)
        : width * (0.065 * crack - 0.086 * (1 - end)) + 0.003 * (random() - 0.5)
      const depth = knob
        ? skirt * (1 - 0.76 * taper ** 2 + 0.18 * crack)
        : Math.max(2 * rise, skirt * (0.43 + 0.57 * end + 0.55 * crack))
      const crest = 1.035 - 0.74 * Math.abs(t - peak) + 0.3 * crack + 0.07 * random()
      const lip = knob
        ? rise * (0.97 - 0.82 * taper ** 2 + 0.14 * crack)
        : rise * (0.34 + 0.66 * end) * (crest + 0.13 * block)
      const heel = lip * (knob ? 0.32 : 0.13 + block * (0.48 + 0.49 * cuts[2]))
      const bevel = Math.min(0.00145, 0.045 * lip)
      const face = depth - 0.23 * rise
      const ridge = 0.5 + 0.32 * cuts[6] + (t - 0.5) * 0.52 * cuts[3]
      const vertex = (along: number, across: number, high: number, shade: number) => {
        const x = cx + c * along - s * across
        const y = cy + s * along + c * across
        points.push(x, y, base(x, y) + high)
        stone.push(
          shade,
          knob ? -0.88 + 0.21 * crack : 0.39 - 0.27 * crack + 0.28 * cuts[4],
          0.43 + 0.24 * crack,
        )
      }
      const first = points.length / 3
      const toe = u + shear * depth
      vertex(toe, edge - depth * 0.89, -0.031, 0.29)
      vertex(toe, edge - face - bevel, heel - bevel, 0.65)
      for (let j = down; j > 0; j--) {
        const f = (j - 0.5) / (down - 0.5)
        const high =
          mix(lip, heel, f) + (knob ? 0.57 : 0.21) * lip * Math.min(f / ridge, (1 - f) / (1 - ridge))
        if (i > 0 && i < steps && j < down) interior.push(points.length / 3)
        vertex(u + shear * f * depth, edge - face * f, high, 0.98 - 0.18 * f ** 3)
      }
      const wear = chipped ? Math.min(0.00108, bevel) : bevel
      const back = edge + (chipped ? 0.25 : 0.29) * rise
      vertex(u, edge - wear, lip, 1.03)
      if (chipped) lips.push(points.length / 3)
      vertex(u, edge, lip - 0.4 * wear, 1.06)
      vertex(u, back, lip * 0.53, 0.95)
      vertex(u, back - 0.4 * wear, lip * 0.53 - wear, 0.69)
      vertex(u, edge - 0.56 * rise, lip * 0.23, 0.41)
      vertex(u, edge - 0.83 * rise, -0.026, 0.28)
      vertex(mix(u, toe, 0.28), edge - 0.35 * depth, -0.051, 0.27)
      vertex(mix(u, toe, 0.62), edge - 0.61 * depth, -0.054, 0.27)
      if (i > 0) {
        for (let j = first; j < first + stride; j++) {
          const next = j + 1 === first + stride ? first : j + 1
          index.push(j - stride, j, next, j - stride, next, next - stride)
        }
      }
    }
    for (const side of [0, 1]) {
      const first = origin + side * steps * stride
      const centre = points.length / 3
      interior.push(centre)
      const middle = 3 * (first + 2 + Math.floor(down / 2))
      points.push(points[middle], points[middle + 1], points[middle + 2] - 0.026)
      stone.push(0.61, knob ? -0.6 : 0.42, 0.39)
      for (let j = 0; j < stride; j++) {
        const a = first + j,
          b = first + ((j + 1) % stride)
        if (side) index.push(b, a, centre)
        else index.push(a, b, centre)
      }
    }
  }

  for (const joint of fields[face]) {
    plate(...joint)
    if (face === 'seam') continue
    const [x, y, angle, width, , rise] = joint
    const count =
      face === 'pillar'
        ? 2 + Math.floor(random() * 6)
        : face === 'rift'
          ? 1 + Math.floor(random() * 4)
          : Math.floor(random() * 3)
    for (let i = 0; i < count; i++) {
      const along = (random() - 0.5) * width * 1.14
      const across = (random() - 0.41) * 0.19
      const span = 0.04 + 0.153 * random() ** 2
      plate(
        x + along * Math.cos(angle) - across * Math.sin(angle),
        y + along * Math.sin(angle) + across * Math.cos(angle),
        angle + (random() - 0.47) * (i ? 0.51 : 2.76),
        span,
        span * (0.22 + 0.77 * random()),
        rise * (0.24 + 0.43 * random()),
      )
    }
  }
  if (face === 'rift') for (const knob of diorite) plate(...knob, true)
  const crust = new BufferGeometry()
  crust.setIndex(index)
  crust.setAttribute('position', new Float32BufferAttribute(points, 3))
  crust.setAttribute('stone', new Float32BufferAttribute(stone, 3))
  crust.computeVertexNormals()
  const solid = mergeGeometries([blade, crust])
  const rim = new Uint8Array(solid.getAttribute('position').count).fill(1)
  const start = blade.getAttribute('position').count
  for (const vertex of interior) rim[start + vertex] = 0
  for (const vertex of lips) rim[start + vertex] = 2
  return solid.setAttribute('rim', new BufferAttribute(rim, 1))
}
