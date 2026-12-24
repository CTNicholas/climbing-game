import { Vector3 } from 'three'
import type { Limb } from '../../core/rig'
import type { Contact, Granite } from '../rock'
import { reach, type Anatomy } from './anatomy'

const tip = new Vector3(),
  closest = new Vector3(),
  joint = new Vector3()

export function canTouch(body: Anatomy, i: Limb, at: Vector3) {
  const length = body.joint(i, at, joint).distanceTo(body.pose.limbs[i].root)
  return (
    length <= reach[i] + 0.008 &&
    length > (i < 2 ? 0.158 : 0.279) &&
    (i < 2 || at.y <= body.maxToeHeight(i, at.x) + 0.004)
  )
}

export function nearbyTouch(body: Anatomy, wall: Granite, i: Limb, at: Vector3): Contact | null {
  const { root } = body.pose.limbs[i]
  const foot = i >= 2
  let best = Infinity
  for (const radius of [0, 0.012, 0.025, 0.04, 0.06, 0.085, 0.115, 0.15, 0.2]) {
    if (radius >= best) break
    const samples = radius === 0 ? 1 : radius < 0.06 ? 12 : 24
    for (let n = 0; n < samples; n++) {
      const angle = (n * 2 * Math.PI) / samples
      const x = at.x + Math.cos(angle) * radius
      const y = at.y + Math.sin(angle) * radius
      if (Math.abs(x) > 1.78 || y < -2.25 || y > 5.6) continue
      if (foot && (x !== body.toeX(i, x) || y > body.maxToeHeight(i, x))) continue
      tip.set(x, y, wall.height(x, y))
      if (foot && body.stride.blocks(i, x, y, tip.z)) continue
      const distance = tip.distanceTo(at)
      if (distance >= best) continue
      const length = body.joint(i, tip, joint).distanceTo(root)
      if (length < (foot ? 0.293 : 0.175) || length > reach[i] + (foot ? -0.006 : 0.008)) continue
      const score = distance + 10 * Math.max(0, length - reach[i])
      if (score < best) {
        best = score
        closest.copy(tip)
      }
    }
  }
  if (best === Infinity) return null
  const touch = wall.contact(closest.x, closest.y, foot)
  touch.grip = 'none'
  touch.purchase = 0
  return touch
}
