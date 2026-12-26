import { Vector3 } from 'three'
import { clamp, ramp } from '../../core/math'
import type { Chain, Pose, RockHeight } from '../../core/rig'

const { max, min } = Math
const u = new Vector3(),
  v = new Vector3(),
  w = new Vector3()
const push = new Vector3(),
  away = new Vector3(),
  palm = new Vector3()

export function between(a: Vector3, b: Vector3, c: Vector3, d: Vector3, separation?: Vector3) {
  u.subVectors(b, a)
  v.subVectors(d, c)
  w.subVectors(a, c)
  const uu = max(1e-9, u.lengthSq()),
    vv = max(1e-9, v.lengthSq()),
    uv = u.dot(v),
    uw = u.dot(w),
    vw = v.dot(w)
  const det = uu * vv - uv * uv
  let s = det > 1e-9 ? clamp((uv * vw - uw * vv) / det) : 0
  const t = clamp((uv * s + vw) / vv)
  s = clamp((uv * t - uw) / uu)
  w.addScaledVector(u, s).addScaledVector(v, -t)
  separation?.copy(w)
  return w.length()
}

export function crossTurn(arm: Chain, hip: Vector3, side: number, aim: Vector3) {
  const across = side * (hip.x - arm.tip.x)
  const high = 0.64 + 0.26 * ramp(0.245, 0.44, across)
  const low = ramp(-0.14, 0.23, across) * ramp(high, 0.33, arm.tip.y - hip.y)
  const reach = arm.contact
    ? 0
    : ramp(0.22, 0.4, side * (hip.x - aim.x)) * ramp(-0.6, -0.14, across) * ramp(0.38, 0.72, aim.y - hip.y)
  return max(low, 0.76 * reach) * (1 - arm.hang)
}

export type Passage = 'above' | 'below'

export function passArm(arm: Chain, fixed: Chain, aim: Vector3, side: number, span: number, path?: Passage) {
  if (!fixed.contact) return
  const across = side * (fixed.tip.x - aim.x)
  if (across > 0.54 && side * (arm.root.x - aim.x) > 0.5) {
    path = aim.y > fixed.tip.y + 0.15 ? 'above' : 'below'
  }
  if (!path) return
  const returning = across < -0.18
  const weight = returning
    ? ramp(min(0.25, -across), 0, side * (arm.tip.x - fixed.tip.x))
    : ramp(0.36, 0.54, across) * ramp(span, span + 0.1, arm.root.distanceTo(aim))
  if (!weight) return
  if (path === 'above') aim.y += weight * max(0, fixed.tip.y + 0.74 - aim.y)
  else aim.y -= weight * max(0, aim.y - fixed.tip.y + 0.32)
  return path
}

export function passHand(arm: Chain, other: Chain, velocity: Vector3, lifted: number) {
  if (!other.contact || Math.abs(arm.tip.y - other.tip.y) > 0.34) return 0
  const { tip, end } = other
  u.subVectors(end, tip)
  const span = max(1e-6, u.x * u.x + u.y * u.y)
  w.copy(arm.end)
  w.z -= lifted
  let raise = 0
  for (let j = 0; j <= 3; j++) {
    v.lerpVectors(arm.tip, w, j / 3).sub(tip)
    for (let k = 0; k <= 4; k++) {
      const x = v.x + k * 0.021 * velocity.x
      const y = v.y + k * 0.021 * velocity.y
      const t = clamp((u.x * x + u.y * y) / span)
      const gap = Math.hypot(x - t * u.x, y - t * u.y)
      raise = max(raise, ramp(0.075, 0.04, gap) * (0.077 + t * u.z - v.z))
    }
  }
  return raise
}

export function crossedArms({ limbs: [left, right] }: Pose) {
  return ramp(0.03, 0.13, left.tip.x - right.tip.x) * ramp(0.16, 0.065, Math.abs(left.tip.y - right.tip.y))
}

export function armCost(p: Pose, arm: Chain, elbow: Vector3, wrist: number, crossed: number) {
  const ribs = min(between(arm.root, elbow, p.chest, p.pelvis), between(elbow, arm.end, p.chest, p.pelvis))
  const face = between(elbow, arm.end, p.head, p.neck)
  const fixed = arm === p.limbs[0] ? p.limbs[1] : p.limbs[0]
  const above = !arm.contact && fixed.contact ? ramp(0.03, 0.13, arm.tip.y - fixed.tip.y) : 0
  const gap =
    above || crossed
      ? min(between(elbow, arm.end, fixed.bend, fixed.end), between(elbow, arm.end, fixed.bend, fixed.root))
      : Infinity
  return (
    15 * max(0, 0.173 - ribs) ** 2 +
    8 * max(0, 0.174 - face) ** 2 +
    0.28 * max(0, 0.59 - wrist) ** 2 +
    9 * above * max(0, 0.11 - gap) ** 2 +
    40 * crossed * max(0, 0.09 - gap) ** 2
  )
}

export function clearSleeve(arm: Chain, other: Chain, h: RockHeight, upper: number, lower: number) {
  const { root, bend, end, tip } = arm
  const room = 0.065 + 0.003 * ramp(0.025, 0.13, end.y - other.end.y)
  palm.subVectors(tip, end)
  for (let k = 0; k < 8; k++) {
    let gap = Infinity
    if (other.contact) {
      const sleeve = between(bend, end, other.bend, other.end, push)
      const shoulder = between(bend, end, other.bend, other.root, away)
      if (shoulder < sleeve) push.copy(away)
      gap = min(sleeve, shoulder)
    }
    if (gap < room) {
      push.setLength(room + 0.001 - gap)
      bend.add(push).sub(root).setLength(upper).add(root)
      end.add(push)
    } else if (bend.z >= h(bend.x, bend.y) + 0.06) break
    const floor = h(bend.x, bend.y) + 0.063
    if (bend.z < floor) {
      const dz = min(upper, floor - root.z)
      bend
        .sub(root)
        .setZ(0)
        .setLength(Math.sqrt(upper ** 2 - dz ** 2))
        .setZ(dz)
        .add(root)
    }
    end.z = max(end.z, h(end.x + palm.x, end.y + palm.y) + 0.012 - palm.z)
    end.sub(bend).setLength(lower).add(bend)
    tip.copy(end).add(palm)
  }
}

export function kneeCost(leg: Chain, knee: Vector3, back: Vector3, shoe: Vector3) {
  u.subVectors(knee, leg.root)
  const behind = u.dot(back)
  v.subVectors(leg.end, knee).normalize()
  const flexed = ramp(0.96, 0.66, u.normalize().dot(v))
  const tracking = u.projectOnPlane(v).normalize().dot(shoe)
  const wide = ramp(0.52, 0.61, Math.abs(leg.tip.x - leg.root.x))
  return (
    5 * max(0, behind - 0.2) ** 2 +
    (0.26 + 0.65 * wide) * flexed * max(0, 0.25 - tracking) ** 2 +
    (1 - wide) * 1.5 * max(0, v.dot(shoe) - 0.88) ** 2 +
    wide * 1.6 * max(0, 0.41 - v.distanceTo(shoe)) ** 2
  )
}
