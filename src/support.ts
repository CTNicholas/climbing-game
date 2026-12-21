import { Vector3 } from 'three'
import { clamp, ramp } from './core/math'
import { type Contact } from './features/rock'
import { limbs, type Limb, type Pose } from './core/rig'

const { min, max, abs, exp, hypot } = Math
export const mass = 74,
  gravity = 9.81
const lever = new Vector3(),
  change = new Vector3(),
  t = new Vector3()

export class Support {
  patch: Contact | null = null
  force = new Vector3()
  share = 1
  capacity = 0
  fraction = 0
  overload = 0
  private shelf = 0

  set(c: Contact | null) {
    this.patch = c
    this.force.setScalar(0)
    this.fraction = this.overload = 0
    this.share = 1
  }

  prepare(i: Limb, pose: Pose) {
    const a = pose.limbs[i],
      patch = this.patch!
    if (i < 2) {
      // A tiny sloping edge and a full jam do not offer the same pulling force.
      const under = clamp((a.root.y - a.tip.y) * 1.05)
      const quality = patch.purchase * (patch.grip === 'sloper' ? 0.63 : 1)
      this.capacity =
        this.share * (65 + 705 * quality ** 0.81) * (1 - 0.43 * under) * (1 - 0.68 * a.fatigue * a.fatigue)
    } else {
      const leverage = ramp(0.15, -0.36, a.end.y - a.root.y)
      this.capacity = this.share * (310 + 584 * leverage) * (1 - 0.37 * a.fatigue)
      this.shelf = this.capacity * clamp((patch.purchase - 0.42) * 1.54)
    }
  }

  project(i: Limb) {
    const f = this.force
    if (i < 2) {
      f.y = max(-0.22 * this.capacity, f.y)
      f.z = min(this.capacity * 0.34, f.z)
    } else {
      // Unilateral shoe contact. Edges carry load mechanically; a smear
      // needs actual pressure against the face to create any shear support.
      f.z = max(0, f.z)
      f.y = max(0, f.y)
      const shear = hypot(f.x, f.y)
      const limit = this.shelf + f.z * this.patch!.friction
      if (shear > limit) {
        f.x *= limit / shear
        f.y *= limit / shear
      }
    }
    if (f.lengthSq() > this.capacity * this.capacity) f.setLength(this.capacity)
  }
}

export class Balance {
  readonly supports = limbs.map(() => new Support())
  readonly residual = new Vector3()
  readonly moment = new Vector3()
  private readonly request = new Vector3()

  // Project contact reactions onto the grip limits and Coulomb cones,
  // rebalancing both translation and torque about the moving centre of mass.
  // Residual forces are applied to the body; they are not discarded.
  resolve(dt: number, p: Pose, com: Vector3, accel: Vector3, rope: Vector3) {
    const supports = this.supports
    let hands = 0,
      feet = 0
    for (const i of limbs)
      if (supports[i].patch) {
        const s = supports[i]
        s.prepare(i, p)
        if (i < 2) hands += s.share
        else feet += s.share
      }
    const demand = this.request.copy(accel)
    demand.y += gravity
    demand.multiplyScalar(mass).sub(rope)
    const error = this.residual.copy(demand)
    const torque = this.moment.crossVectors(rope, lever.subVectors(p.tie, com))
    const loadOnFeet = feet > 0 ? (hands > 0 ? 0.69 : 1) : 0
    for (const i of limbs) {
      const s = supports[i]
      if (!s.patch) continue
      const w = s.share / max(0.03, i < 2 ? hands : feet)
      const share = i < 2 ? 1 - loadOnFeet : loadOnFeet
      s.force.set(
        demand.x * share * w,
        demand.y * share * w,
        (demand.z * share + (i < 2 ? -1 : 1) * max(0, demand.y) * 0.162) * w,
      )
      s.project(i)
      error.sub(s.force)
      torque.sub(t.crossVectors(lever.subVectors(s.patch.point, com), s.force))
    }
    for (let k = 0; k < 9; k++) {
      for (let index = 0; index < 4; index++) {
        const i = (k % 2 ? 3 - index : index) as Limb
        const s = supports[i]
        if (!s.patch) continue
        lever.subVectors(s.patch.point, com)
        change.copy(s.force).negate()
        const impulse = 0.73 / (1 + 1.58 * lever.lengthSq())
        s.force.addScaledVector(error, impulse).addScaledVector(t.crossVectors(torque, lever), impulse * 1.58)
        s.project(i)
        change.add(s.force)
        error.sub(change)
        torque.sub(t.crossVectors(lever, change))
      }
    }
    // A position without a reaction force has ballistic acceleration.
    accel.addScaledVector(error, -1 / mass)
    let effort = 0
    const deficit = max(0, error.y) / (mass * gravity) + torque.length() / 670
    for (const i of limbs) {
      const a = p.limbs[i],
        s = supports[i],
        hand = i < 2
      if (!s.patch) {
        a.fatigue = max(0, a.fatigue - dt * (hand ? 0.106 : 0.066))
        a.load = 0
        continue
      }
      const load = s.force.length()
      a.load = load
      s.fraction = load / max(1, s.capacity)
      const bend = clamp(1 - a.root.distanceTo(a.end) / (hand ? 0.574 : 0.861))
      const flex = s.fraction * (1 + (hand ? 0.46 : 0.21) * bend)
      const pump = hand ? max(0, flex - 0.34) ** 2 * 0.091 : max(0, flex - 0.63) ** 2 * 0.027
      const recovery = hand ? 0.033 * ramp(0.39, 0.06, flex) : 0.019 * ramp(0.65, 0.18, flex)
      a.fatigue = clamp(a.fatigue + dt * (pump - recovery))
      // When a fully loaded patch cannot balance a moment it starts to peel.
      const shear = hand ? 0 : max(0, hypot(s.force.x, s.force.y) - s.force.z * s.patch.friction)
      const saturated = s.fraction > 0.989 || (!hand && shear > 0 && s.patch.purchase < 0.57)
      const lost = saturated && deficit > 0.095 && s.share > 0.8
      s.overload = max(0, s.overload + dt * (lost ? 0.35 + min(1, deficit) * 1.7 : -1.4))
      effort = max(effort, (hand ? 0.88 : 0.55) * flex + 0.53 * a.fatigue)
    }
    p.effort += (clamp(effort + (0.17 * abs(accel.y)) / gravity) - p.effort) * (1 - exp(-dt * 2.8))
  }
}
