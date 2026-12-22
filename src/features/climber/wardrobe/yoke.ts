import { Vector3, type Quaternion } from 'three'
import { ramp } from '../../../core/math'
import type { Loft } from './loft'

const seam = new Vector3()
const adjoining = new Vector3()
const bicep = new Vector3()
const radial = new Vector3()
const normal = new Vector3()
const point = new Vector3()
const vertical = new Vector3()

function cutArmholes({ rows, stride, n, geometry }: Loft) {
  const pit = rows.findIndex(([y]) => y >= 0.336)
  const top = rows.findIndex(([y]) => y >= 0.505)
  const span = top - pit
  const width = Array.from({ length: span + 1 }, (_, k) => {
    const t = (2 * (rows[pit + k][0] - rows[pit][0])) / (rows[top][0] - rows[pit][0]) - 1
    return Math.sqrt(49 - 45 * t * t)
  })
  const outside = (id: number) => {
    const x = (id % stride) % (n / 2)
    return Math.min(x, n / 2 - x) >= Math.round(width[Math.floor(id / stride) - pit])
  }
  const cloth: number[] = []
  const grid = geometry.index!.array
  for (let k = 0; k < grid.length; k += 6) {
    const a = grid[k]
    if (a >= pit * stride && a < top * stride) {
      const kept = [a, a + 1, a + stride + 1, a + stride].filter(outside)
      if (kept.length === 3) cloth.push(...kept)
      if (kept.length < 4) continue
    }
    cloth.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride)
  }
  geometry.setIndex(cloth)

  const half = [
    [top, 0],
    [top, 1],
  ]
  for (let k = span; k >= 0; k--) half.push([pit + k, width[k]])
  half.push([pit, 1], [pit, 0])
  const rim = half.concat(
    half
      .slice(1, -1)
      .reverse()
      .map(([row, x]) => [row, -x]),
  )
  const uv = geometry.attributes.uv
  return [n / 2, 0].map((side) =>
    rim.map(([row, x]) => {
      const column = (n + side - x) % n
      const id = row * stride + Math.round(column)
      const fraction = column - Math.round(column)
      uv.setX(id, column / n)
      return { id, neighbour: id + Math.sign(fraction), weight: Math.abs(fraction) }
    }),
  )
}

export class Yoke {
  static readonly upperArm = 0.216
  private readonly holes: ReturnType<typeof cutArmholes>
  readonly stitches: number

  constructor(private readonly body: Loft) {
    this.holes = cutArmholes(body)
    this.stitches = this.holes[0].length
  }

  fit(
    sleeves: Loft,
    side: number,
    arm: Vector3,
    outward: Vector3,
    axis: Vector3,
    cross: Vector3,
    chest: Quaternion,
  ) {
    const { rows, points, stride, n } = sleeves
    const hole = this.holes[side === 1 ? 1 : 0]
    const base = side === 1 ? sleeves.size : 0
    const join = rows.findIndex(([v]) => v >= Yoke.upperArm)
    const body = this.body
    vertical.set(0, 1, 0).applyQuaternion(chest)
    for (let j = 0; j < n; j++) {
      const { id, neighbour, weight } = hole[j]
      seam
        .fromBufferAttribute(body.points, id)
        .lerp(adjoining.fromBufferAttribute(body.points, neighbour), weight)
      points.setXYZ(base + j, seam.x, seam.y, seam.z)
    }
    for (let j = 0; j < n; j++) {
      const stitch = hole[j].id
      seam.fromBufferAttribute(points, base + j).multiplyScalar(0.5)
      seam.addScaledVector(adjoining.fromBufferAttribute(points, base + ((j + n - 1) % n)), 0.25)
      seam.addScaledVector(adjoining.fromBufferAttribute(points, base + ((j + 1) % n)), 0.25)
      body.points.setXYZ(stitch, seam.x, seam.y, seam.z)
      if (stitch % body.stride === 0) body.points.setXYZ(stitch + body.n, seam.x, seam.y, seam.z)
    }
    for (let j = 0; j <= n; j++) {
      const stitch = hole[j % n].id
      seam.fromBufferAttribute(body.points, stitch)
      points.setXYZ(base + j, seam.x, seam.y, seam.z)
      normal.fromBufferAttribute(body.normals, stitch)
      radial.copy(axis).multiplyScalar(sleeves.cos[j]).addScaledVector(cross, sleeves.sin[j])
      bicep.fromBufferAttribute(points, base + join * stride + j)
      const pressure = -radial.dot(outward)
      const inside = ramp(0.1, 0.9, pressure)
      const pit = ramp(-0.2, -1, sleeves.cos[j])
      const lift = 0.028 * ramp(0, 1, sleeves.cos[j]) + 0.028 * pit
      const ease = (0.055 - 0.047 * pressure) * (1 - 0.62 * pit)
      const across = Math.max(0, normal.dot(outward) * ease + normal.dot(vertical) * lift)
      const roll = 0.0015 - (0.68 - 0.48 * inside) * across
      for (let k = 1; k < join; k++) {
        const id = base + k * stride + j
        const t = (rows[k][0] - rows[0][0]) / (rows[join][0] - rows[0][0])
        const a = 1 - t
        const shoulder = 3 * a * a * t
        const upper = 3 * a * t * t
        const fold = sleeves.drape[id] * 4 * a * t * (1 + 0.7 * inside)
        point
          .lerpVectors(seam, bicep, t * t * t + upper + 0.28 * inside * shoulder)
          .addScaledVector(outward, shoulder * ease)
          .addScaledVector(vertical, shoulder * lift)
          .addScaledVector(normal, roll * shoulder + a * fold)
          .addScaledVector(arm, -upper * (0.064 - 0.044 * pressure) * (1 - 0.36 * pit))
          .addScaledVector(radial, (0.017 - 0.01 * pit) * upper + t * fold)
        points.setXYZ(id, point.x, point.y, point.z)
      }
    }
  }

  finish(sleeves: Loft) {
    const { normals, stride, n } = this.body
    for (let i = 0; i < 2; i++) {
      const base = i * sleeves.size
      for (let j = 0; j < sleeves.n; j++) {
        const { id } = this.holes[i][j]
        normal.fromBufferAttribute(normals, id)
        normal.addScaledVector(adjoining.fromBufferAttribute(sleeves.normals, base + j), 0.72).normalize()
        normals.setXYZ(id, normal.x, normal.y, normal.z)
        if (id % stride === 0) normals.setXYZ(id + n, normal.x, normal.y, normal.z)
        sleeves.normals.setXYZ(base + j, normal.x, normal.y, normal.z)
        if (!j) sleeves.normals.setXYZ(base + sleeves.n, normal.x, normal.y, normal.z)
      }
    }
  }
}
