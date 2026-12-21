import { MathUtils, Vector3, type Group } from 'three'
import type { Chain } from '../core/rig'
import { Loft } from './loft'
import { ribs, weave } from './weave'

const along = new Vector3(),
  across = new Vector3(),
  bend = new Vector3()
const { smoothstep } = MathUtils

/** A single piece of ribbing runs out from under the gathered sleeve, over
 * the folded hem and back up inside it. The opening stays hollow. */
export class Cuffs {
  readonly cloth: Loft
  constructor(parent: Group) {
    this.cloth = new Loft(
      parent,
      'Turned wool cuffs',
      weave('cuff'),
      ribs * 4,
      [
        // Distance along the fabric from the fold, radii, contact shadow.
        [-0.07, 0.041, 0.039, 0.35],
        [-0.058, 0.042, 0.038, 0.46],
        [-0.053, 0.042, 0.037, 0.62],
        [-0.05, 0.041, 0.036, 0.82],
        [-0.047, 0.042, 0.036, 0.98],
        [-0.042, 0.041, 0.035],
        [-0.031, 0.04, 0.033],
        [-0.016, 0.0385, 0.0315],
        [-0.008, 0.038, 0.031],
        [-0.006, 0.0376, 0.0306, 0.92],
        [-0.004, 0.0394, 0.0322],
        [-0.002, 0.039, 0.0319],
        [-0.0006, 0.0376, 0.0308],
        [0, 0.0358, 0.029, 0.96],
        [0.0006, 0.0343, 0.0275, 0.82],
        [0.002, 0.0332, 0.0263, 0.63],
        [0.004, 0.0328, 0.026, 0.48],
        [0.009, 0.033, 0.0265, 0.34],
        [0.018, 0.034, 0.028, 0.19],
        [0.036, 0.036, 0.03, 0.13],
      ],
      0.0035,
      [
        [-0.043, 0.006, 0.0014, 4.8, 0.009, 0.7],
        [-0.018, 0.005, 0.00085, 2.2, -0.006, 0.26],
      ],
      2,
    )
  }

  fit(i: number, c: Chain, wristX: Vector3) {
    along.subVectors(c.end, c.bend).normalize()
    across.crossVectors(along, wristX)
    bend.subVectors(c.tip, c.end).normalize()
    const flexX = bend.dot(wristX),
      flexZ = bend.dot(across)
    const tension = smoothstep(c.root.distanceTo(c.end), 0.22, 0.575)
    const exposed = 0.044 + 0.014 * tension + 0.005 * smoothstep(c.tip.y - c.root.y, 0.12, 0.63) + i * 0.002
    const { rows, stride, cos, sin, drape, size, points } = this.cloth
    for (let j = 0; j < stride; j++) {
      const x = cos[j],
        z = sin[j]
      const pressure = x * flexX + z * flexZ
      const slant = 0.0042 * pressure + 0.0024 * x + 0.0015 * z * (3 - 4 * z * z)
      const ridge = 0.00055 * Math.cos(j * Math.PI * 0.5)
      for (let k = 0; k < rows.length; k++) {
        const [v, w, h] = rows[k],
          index = i * size + k * stride + j
        const r = drape[index] + ridge * (1 - 0.74 * smoothstep(v, -0.004, 0.004))
        // The angular order stays the same while the inner wall travels
        // back toward the elbow. This also reverses its surface normals.
        const d = -exposed - Math.abs(v) + slant * smoothstep(v, -0.063, -0.005)
        const u = x * (w + r),
          a = z * (h + r)
        points.setXYZ(
          index,
          c.end.x + along.x * d + wristX.x * u + across.x * a,
          c.end.y + along.y * d + wristX.y * u + across.y * a,
          c.end.z + along.z * d + wristX.z * u + across.z * a,
        )
      }
    }
    return exposed + 0.053
  }
}
