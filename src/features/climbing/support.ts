import { Vector3 } from 'three'
import { clamp, ramp } from '../../core/math'
import { type Contact } from '../rock'
import { limbs, type Chain, type Limb, type Pose } from '../../core/rig'

const { min, max, abs, exp, hypot } = Math
export const mass = 74,
  gravity = 9.81
const lever = new Vector3(),
  change = new Vector3(),
  t = new Vector3()

const solidPurchase = 0.81
const minimumPurchase = 0.16
export const takesWeight = (c: Contact) => c.grip !== 'none' && c.purchase >= minimumPurchase
export type HoldQuality = 'poor' | 'medium' | 'good'

export function plant(i: Limb, c: Contact): Contact {
  if (takesWeight(c)) return c
  return { ...c, grip: 'smear', purchase: i < 2 ? minimumPurchase : max(0.42, c.purchase) }
}

export function holdQuality(i: Limb, c: Contact): HoldQuality {
  if (c.purchase < (i < 2 ? 0.44 : 0.54)) return 'poor'
  return c.purchase < solidPurchase ? 'medium' : 'good'
}

export class Support {
  touch: Contact | null = null
  patch: Contact | null = null
  force = new Vector3()
  share = 1
  capacity = 0
  fraction = 0
  overload = 0
  slipping = 0
  private shelf = 0
  private planted = 0
  private restingLoad = 0
  private pressure = 0

  set(c: Contact | null) {
    this.touch = c
    this.patch = c && takesWeight(c) ? c : null
    this.force.setScalar(0)
    this.capacity = this.fraction = this.overload = this.slipping = 0
    this.planted = this.restingLoad = this.pressure = 0
    this.share = 1
  }

  slips(losing: boolean, dt: number, duration = 0.9) {
    this.slipping = clamp(this.slipping + dt * (losing ? 1 / duration : -3.6))
    return this.slipping >= 1
  }

  measure(i: Limb, a: Chain, fourContacts: boolean, dt: number) {
    a.load = this.force.length()
    this.fraction = a.load / max(1, this.capacity)
    const weight = a.load / (mass * gravity)
    if (!this.planted || (fourContacts && this.planted < 0.3)) this.restingLoad = weight
    else if (fourContacts) this.restingLoad += (weight - this.restingLoad) * (1 - exp(-dt * 8))
    this.planted += dt
    const extra = ramp(0.014, 0.035, weight - this.restingLoad)
    const heavy = i < 2 ? ramp(0.28, 0.41, weight) : ramp(0.46, 0.63, weight)
    const bearing = ramp(0.09, 0.17, weight) * max(extra, heavy)
    this.pressure += (bearing - this.pressure) * (1 - exp(-dt * 11))
    return weight
  }

  warn(a: Chain, overreach: number, tipping: number, dt: number, loneFoot: boolean, relaxing: boolean) {
    const weak = ramp(solidPurchase, 0.32, this.patch!.purchase)
    const effort = ramp(0.77 - 0.44 * weak, 1 - 0.29 * weak, this.fraction)
    const tiring = ramp(0.57, 1, a.fatigue) * ramp(0, 80, a.load)
    const losing = a.fatigue >= 1 || this.overload > 0.183 || overreach > 0.038 || tipping > 0.49
    const duration = (loneFoot ? 0.85 : 2.3) * (relaxing ? 1.5 : 1)
    const slipped = this.slips(loneFoot || losing, dt, duration)
    const strain = max(
      weak * 0.55,
      effort * (0.45 + weak * 0.25),
      tiring,
      ramp(0.12, 0.64, tipping),
      ramp(0.012, 0.21, this.overload) * 0.76,
      ramp(0, 0.22, this.slipping),
    )
    const pressure = max(this.pressure, ramp(0.1, 0.33, tipping) * ramp(65, 125, a.load))
    const target = strain * ramp(0.17, 0.29, this.planted) * ramp(0.45, 0.82, pressure)
    a.strain += (target - a.strain) * (1 - exp(-dt * 14))
    if (a.strain < 0.001) a.strain = 0
    return slipped
  }

  prepare(i: Limb, pose: Pose) {
    const a = pose.limbs[i],
      patch = this.patch!
    if (i < 2) {
      const under = clamp((a.root.y - a.tip.y) * 1.05)
      const quality = patch.purchase * (patch.grip === 'sloper' || patch.grip === 'smear' ? 0.63 : 1)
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
      if (this.patch!.grip === 'smear') f.z = max(0, f.z)
    } else {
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

  resolve(dt: number, p: Pose, com: Vector3, accel: Vector3, rope: Vector3, relaxing = false, crossed = 0) {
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
    const footShare = relaxing ? 0.86 : 0.69
    const loadOnFeet = feet > 0 ? (hands > 0 ? footShare : 1) : 0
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

    accel.addScaledVector(error, -1 / mass)
    let effort = 0
    const twist = torque.y * (1 - 0.65 * clamp(hands - 1) * max(crossed, clamp(feet - 1)))
    const deficit = max(0, error.y) / (mass * gravity) + hypot(torque.x, twist, torque.z) / 670
    const relief = relaxing
      ? ramp(0.4, 0.75, (supports[2].force.y + supports[3].force.y) / (mass * gravity))
      : 0
    for (const i of limbs) {
      const a = p.limbs[i],
        s = supports[i],
        hand = i < 2
      if (!s.patch) {
        a.fatigue = max(0, a.fatigue - dt * (hand ? 0.106 : 0.066))
        a.load = 0
        continue
      }
      const weight = s.measure(i, a, hands + feet === 4, dt)
      const bend = clamp(1 - a.root.distanceTo(a.end) / (hand ? 0.574 : 0.861))
      const flex = s.fraction * (1 + (hand ? 0.46 : 0.21) * bend)
      let pump = hand ? max(0, flex - 0.34) ** 2 * 0.091 : max(0, flex - 0.63) ** 2 * 0.027
      if (hand && hands === 1) {
        if (feet) pump += 0.039 * ramp(0.225, 0.44, weight)
        else pump *= 1 + 4 * ramp(0.82, 0.98, s.force.y / (mass * gravity))
      } else if (!hand && feet === 1 && hands) pump += 0.032 * ramp(0.415, 0.76, weight)
      let recovery = hand ? 0.033 * ramp(0.39, 0.06, flex) : 0.019 * ramp(0.65, 0.18, flex)
      if (relief) recovery += (hand ? 0.072 : 0.046) * relief * ramp(0.85, 0.26, flex)
      a.fatigue = clamp(a.fatigue + dt * (pump - recovery))

      const shear = hand ? 0 : max(0, hypot(s.force.x, s.force.y) - s.force.z * s.patch.friction)
      const saturated = s.fraction > 0.989 || (!hand && shear > 0 && s.patch.purchase < 0.57)
      const needed = s.force.y + error.y
      const lost = saturated && deficit > 0.095 && s.share > 0.8 && (!hand || needed > mass * gravity * 0.55)
      s.overload = clamp(s.overload + dt * (lost ? 0.35 + min(1, deficit) * 1.7 : -1.4), 0, 0.24)
      effort = max(effort, (hand ? 0.88 : 0.55) * flex + 0.53 * a.fatigue)
    }
    p.effort += (clamp(effort + (0.17 * abs(accel.y)) / gravity) - p.effort) * (1 - exp(-dt * 2.8))
  }
}
