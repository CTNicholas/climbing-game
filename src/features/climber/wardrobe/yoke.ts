import { Vector3 } from 'three'
import { ramp } from '../../../core/math'
import type { Pose } from '../../../core/rig'
import type { Loft } from './loft'

const join = new Vector3()
const pivot = new Vector3()
const radial = new Vector3()
const normal = new Vector3()

function round(panel: Loft, first: number, end: number) {
  const { points, normals } = panel
  for (let i = first; i < end; i++) {
    radial.fromBufferAttribute(points, i)
    const distance = radial.distanceToSquared(join)
    if (distance >= 0.103 ** 2) continue
    radial.sub(pivot).normalize()
    normal.fromBufferAttribute(normals, i)
    const weight = 0.8 * ramp(0.103 ** 2, 0.045 ** 2, distance) * ramp(0.32, 0.72, normal.dot(radial))
    normal.lerp(radial, weight).normalize()
    normals.setXYZ(i, normal.x, normal.y, normal.z)
  }
}

export function smoothYoke(body: Loft, sleeves: Loft, pose: Pose) {
  const back = body.rows.findIndex(([y]) => y >= 0.29) * body.stride
  const cap = sleeves.rows.findIndex(([v]) => v >= 0.27) * sleeves.stride
  for (let i = 0; i < 2; i++) {
    const inward = i ? -1 : 1
    const { root } = pose.limbs[i]
    join
      .set(inward * 0.015, -0.022, 0.074)
      .applyQuaternion(pose.chestQ)
      .add(root)
    pivot
      .set(inward * 0.078, -0.044, 0.014)
      .applyQuaternion(pose.chestQ)
      .add(root)
    round(body, back, body.size)
    round(sleeves, i * sleeves.size, i * sleeves.size + cap)
  }
}
