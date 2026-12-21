import * as T from 'three'
import type { Chain } from '../core/rig'

// Asymmetric right last, in mm relative to the tip of the big toe.
// Length, lateral offset, half-width, outsole, rand, vamp.
const last = [
  [0, 0, 0, 0, 0, 0],
  [2, 1, 12, -8, 3, 11],
  [6, 3, 21, -12, 6, 17],
  [14, 8, 32, -14, 7, 24],
  [27, 10, 41, -15, 8, 31],
  [45, 10, 47, -15, 9, 37],
  [63, 8, 50, -14, 8, 40],
  [80, 7, 49, -12, 5, 46],
  [98, 5, 45, -7, 8, 59],
  [112, 2, 41, 0, 14, 73],
  [128, 1, 39, 4, 19, 85],
  [144, 0, 38, 5, 20, 81],
  [157, 0, 37, 2, 19, 65],
  [170, 0, 37, -3, 16, 58],
  [190, 0, 37, -8, 13, 63],
  [202, 0, 34, -9, 15, 73],
  [213, 0, 29, -6, 19, 83],
  [222, 0, 19, 0, 23, 79],
  [227, 0, 12, 9, 26, 68],
  [230, 0, 4, 22, 33, 53],
  [231, 0, 0, 38, 38, 38],
]
const rubber = 0x17191d,
  black = 0x101215,
  graphite = 0x292c30,
  suede = 0x47494c
const thread = 0xa59878,
  ochre = 0xbc6f32
const pi = Math.PI
type Vertex = [number, number, number, number]

/** u in [0,1] over the upper, [1,2] under the sole. Derive the instep straps,
 * reinforcement panels and sidewall from the same last so they sit on the shoe. */
function sample(u: number, z: number, lift: number, color: number): Vertex {
  let k = 1
  while (k < last.length - 1 && last[k][0] < z) k++
  const a = last[k - 1],
    b = last[k]
  const t = (z - a[0]) / (b[0] - a[0])
  const mix = (i: number) => a[i] + t * (b[i] - a[i])
  const w = mix(2),
    base = mix(3),
    rim = mix(4)
  const c = Math.cos(pi * u),
    s = Math.sin(pi * u)
  const x = mix(1) + Math.sign(c) * Math.abs(c) ** 0.83 * (w + lift)
  const y = s >= 0 ? rim + s * (mix(5) + lift - rim) : rim - (-s) ** 0.36 * (rim - base + lift)
  return [x, y, z, color]
}

function build() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const dye = new T.Color()
  // Bake every panel into the same indexed mesh. No separate draw per strap, stitch or pull tab.
  function panel(n: number, rows: number, place: (u: number, v: number) => Vertex) {
    const offset = positions.length / 3
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= n; i++) {
        const [x, y, z, shade] = place(i / n, j / rows)
        positions.push(x * 0.001, y * 0.001, z * 0.001)
        const id = offset + j * (n + 1) + i
        dye.setHex(shade).multiplyScalar(1 + 0.12 * Math.sin(id * 38.61) + 0.05 * Math.cos(id * 59.1))
        colors.push(dye.r, dye.g, dye.b)
        if (j < rows && i < n) indices.push(id, id + 1, id + n + 1, id + 1, id + n + 2, id + n + 1)
      }
    }
  }
  const rows = 2 * (last.length - 1)
  panel(40, rows, (u, v) => {
    const i = Math.floor(v * rows)
    const z = 0.5 * (last[Math.floor(i / 2)][0] + last[Math.ceil(i / 2)][0])
    const upper = z < 51 || z > 214 ? graphite : u > 0.15 && u < 0.85 ? suede : 0x373e44
    const outsole = u > 1.22 && u < 1.78 && z > 82 && z < 150 ? 0x343438 : rubber
    return sample(u * 2, z, 0, u < 1 ? upper : outsole)
  })
  // Black sticky toe patch curves down toward the ball, with scuffed edge.
  panel(24, 10, (u, v) => {
    const z = (49 + 27 * Math.abs(2 * u - 1) ** 2 + 7 * u) * v
    const edge = v > 0.98 ? 0x48494a : v > 0.88 ? 0x212225 : graphite
    return sample(u, z, Math.min(1, z * 0.25) * 1.05, edge)
  })
  for (const s of [-1, 1]) {
    const side = (a: number) => (s > 0 ? a : 1 - a)
    panel(6, 37, (u, v) => {
      const z = 12 + 210 * v
      const edge = 0.038 + 0.09 * (v - 0.35) ** 2 + 0.101 * Math.exp(-((v - 0.8) ** 2) * 54)
      return sample(side(u * edge), z, 1.62 - 0.7 * u, u === 1 ? 0x353636 : black)
    })
    panel(5, 16, (u, v) => {
      const line = 0.19 - 0.108 * Math.sin(pi * v) + 0.047 * u
      return sample(side(line), 70 + 134 * v, 1.26, u === 1 ? thread : 0x818076)
    })
  }
  // Two broad hook-and-loop slings, folded binding, bar tacks and metal loops.
  for (const k of [0, 1]) {
    const strap = (u: number, v: number, lift: number, dye: number) => {
      const z = 69 + k * 34 + 24 * v + (k ? -1 : 1) * (u - 0.5) * 14
      return sample(0.058 + 0.83 * u, z, lift, dye)
    }
    panel(24, 10, (u, v) => {
      const rim = Math.min(v, 1 - v, u * 2, (1 - u) * 2)
      const dye = rim < 0.03 ? black : rim < 0.13 ? 0x646260 : 0x33363b
      return strap(u, v, rim < 0.03 ? 2.2 : 4.5, dye)
    })
    panel(3, 7, (u, v) => strap(0.078 + u * 0.031, 0.21 + v * 0.58, 5.4, v === 1 ? graphite : ochre))
    panel(4, 8, (u, v) =>
      strap(
        0.79 + 0.067 * u,
        -0.09 + 1.18 * v,
        5.7,
        u === 0 || u === 1 || v === 0 || v === 1 ? 0x828584 : black,
      ),
    )
  }
  // Padded opening with dark lining.
  panel(40, 6, (u, v) => {
    const c = Math.cos(2 * pi * u),
      s = Math.sin(2 * pi * u)
    const r = [0.78, 0.97, 1, 0.95, 0.86, 0.8, 0.69][Math.round(v * 6)]
    const height = [30, 54, 67, 72, 73, 67, 38][Math.round(v * 6)] + s * s * 14
    return [40 * c * r, height, 169 - 43 * s * r, v === 0.5 ? 0x686866 : v > 0.5 ? black : graphite]
  })
  const pull = [
    [222, 31],
    [231, 47],
    [235, 72],
    [239, 96],
    [235, 108],
    [227, 110],
    [222, 106],
    [215, 75],
  ]
  panel(8, pull.length - 1, (u, v) => {
    const [z, y] = pull[Math.round(v * (pull.length - 1))]
    return [16 * (u - 0.5), y, z, u === 0.5 ? ochre : u === 0 || u === 1 ? suede : black]
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export class Shoes {
  private readonly pair: T.Mesh[] = []

  constructor(group: T.Group) {
    const last = build()
    const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.69, side: T.DoubleSide })
    for (const sign of [-1, 1]) {
      const shoe = new T.Mesh(last, material)
      shoe.name = 'Edging shoe'
      shoe.scale.x = sign
      shoe.castShadow = shoe.receiveShadow = true
      this.pair.push(shoe)
      group.add(shoe)
    }
  }

  fit(index: number, foot: Chain) {
    const shoe = this.pair[index]
    const dx = foot.end.x - foot.tip.x,
      dz = foot.end.z - foot.tip.z
    shoe.position.copy(foot.tip)
    shoe.rotation.y = Math.atan2(dx, dz)
    shoe.scale.z = T.MathUtils.clamp(Math.hypot(dx, dz) / 0.164, 0.86, 1.16)
    shoe.scale.y = T.MathUtils.clamp((foot.end.y - foot.tip.y) / 0.07, 0.81, 1.22)
  }
}
