import { BufferAttribute, BufferGeometry, Float32BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, mix } from '../../core/math'
import type { RockHeight } from '../../core/rig'

type Break = [x: number, y: number, angle: number, width: number, skirt: number, lift: number]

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

export function exfoliate(blade: BufferGeometry, base: RockHeight) {
  const points: number[] = [],
    stone: number[] = [],
    interior: number[] = [],
    index: number[] = []
  let seed = 981427
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296

  function plate(cx: number, cy: number, angle: number, width: number, skirt: number, rise: number) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const steps = Math.ceil(width / 0.014),
      down = Math.ceil(skirt / 0.023)
    const stride = down + 10
    const block = clamp((width - 0.13) / 0.21)
    const shear = (random() - 0.5) * 0.83
    const peak = 0.18 + random() * 0.64
    const cuts = Array.from({ length: 7 }, () => random() - 0.5)
    const origin = points.length / 3
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const u = (t - 0.5) * width
      const n = Math.min(4, Math.floor(t * 5))
      const crack = mix(cuts[n], cuts[n + 1], t * 5 - n)
      const end = clamp(Math.min(t * 6, (1 - t) * 4.1))
      const edge = width * (0.065 * crack - 0.086 * (1 - end)) + 0.003 * (random() - 0.5)
      const depth = Math.max(2 * rise, skirt * (0.43 + 0.57 * end + 0.55 * crack))
      const crest = 1.035 - 0.74 * Math.abs(t - peak) + 0.3 * crack + 0.07 * random()
      const lip = rise * (0.34 + 0.66 * end) * (crest + 0.13 * block)
      const heel = lip * (0.13 + block * (0.48 + 0.49 * cuts[2]))
      const bevel = Math.min(0.00145, 0.045 * lip)
      const face = depth - 0.23 * rise
      const ridge = 0.5 + 0.32 * cuts[6] + (t - 0.5) * 0.52 * cuts[3]
      const vertex = (along: number, across: number, high: number, shade: number) => {
        const x = cx + c * along - s * across
        const y = cy + s * along + c * across
        points.push(x, y, base(x, y) + high)
        stone.push(shade, 0.39 - 0.27 * crack + 0.28 * cuts[4], 0.43 + 0.24 * crack)
      }
      const first = points.length / 3
      const toe = u + shear * depth
      vertex(toe, edge - depth * 0.89, -0.031, 0.29)
      vertex(toe, edge - face - bevel, heel - bevel, 0.65)
      for (let j = down; j > 0; j--) {
        const f = (j - 0.5) / (down - 0.5)
        const high = mix(lip, heel, f) + 0.21 * lip * Math.min(f / ridge, (1 - f) / (1 - ridge))
        if (i > 0 && i < steps && j < down) interior.push(points.length / 3)
        vertex(u + shear * f * depth, edge - face * f, high, 0.98 - 0.18 * f ** 3)
      }
      vertex(u, edge - bevel, lip, 1.03)
      vertex(u, edge, lip - 0.4 * bevel, 1.06)
      vertex(u, edge + 0.29 * rise, lip * 0.53, 0.95)
      vertex(u, edge + 0.29 * rise - 0.4 * bevel, lip * 0.53 - bevel, 0.69)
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
      stone.push(0.61, 0.42, 0.39)
      for (let j = 0; j < stride; j++) {
        const a = first + j,
          b = first + ((j + 1) % stride)
        if (side) index.push(b, a, centre)
        else index.push(a, b, centre)
      }
    }
  }

  for (const joint of breaks) {
    plate(...joint)
    const [x, y, angle, width, , rise] = joint
    const count = 2 + Math.floor(random() * 6)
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
  const crust = new BufferGeometry()
  crust.setIndex(index)
  crust.setAttribute('position', new Float32BufferAttribute(points, 3))
  crust.setAttribute('stone', new Float32BufferAttribute(stone, 3))
  crust.computeVertexNormals()
  const solid = mergeGeometries([blade, crust])
  const rim = new Uint8Array(solid.getAttribute('position').count).fill(1)
  const start = blade.getAttribute('position').count
  for (const vertex of interior) rim[start + vertex] = 0
  return solid.setAttribute('rim', new BufferAttribute(rim, 1))
}
