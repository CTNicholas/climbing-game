import { Vector3, Vector4 } from 'three'
import type { Pose } from '../../core/rig'

export type ContactSource = { pose: Pose; pads: readonly Vector3[] }

export class ContactLight {
  readonly contactAO = { value: Array.from({ length: 14 }, () => new Vector4()) }
  readonly fingerPads = { value: Array.from({ length: 20 }, () => new Vector3()) }
  readonly paired = { value: false }

  private set(layer: number, p: Pose, pads: readonly Vector3[]) {
    for (let i = 0; i < 7; i++) {
      const v = i < 4 ? p.limbs[i].tip : i === 4 ? p.pelvis : i === 5 ? p.chest : p.head
      this.contactAO.value[layer * 7 + i].set(v.x, v.y, v.z, i < 4 ? 13 : i === 6 ? 3.8 : 2.65)
    }
    for (let i = 0; i < 10; i++) this.fingerPads.value[layer * 10 + i].copy(pads[i])
  }

  update(pose: Pose, pads: readonly Vector3[], partner?: ContactSource) {
    this.set(0, pose, pads)
    this.paired.value = !!partner
    if (partner) this.set(1, partner.pose, partner.pads)
  }
}
