import { Vector3 } from 'three'
import { clamp, mix, ramp } from '../../core/math'
import { side, type Chain, type Limb, type Pose } from '../../core/rig'
import { between } from './mobility'

const { abs, exp, max, min, sqrt } = Math
const shoeRoom = 0.12
const legRoom = 0.135
const stepOver = 0.12
const heelSwing = 0.143
const u = new Vector3(),
  heel = new Vector3()

export class Crossover {
  front: Limb | null = null
  amount = 0
  parallel = 0
  private abreast = 0
  private wary = 0
  private uncross = 0
  private readonly raised = [0, 0]
  private readonly spots = [new Vector3(), new Vector3()]
  private readonly thigh = new Vector3()
  private readonly otherThigh = new Vector3()
  constructor(private readonly pose: Pose) {}

  get trailing(): Limb | null {
    const [, , left, right] = this.pose.limbs
    return this.front !== null && right.tip.x < left.tip.x ? (this.front === 2 ? 3 : 2) : null
  }

  update(dt: number) {
    const [, , left, right] = this.pose.limbs
    const apart = right.tip.x - left.tip.x
    if (this.pose.falling || apart > 0.2 || (left.contact && right.contact && apart > 0)) this.front = null
    if (this.front === null && left.contact !== right.contact) this.front = left.contact ? 3 : 2
    const amount = this.front === null || this.pose.falling ? 0 : ramp(0.2, -0.13, apart)
    this.amount = dt ? mix(this.amount, amount, 1 - exp(-dt * 14)) : amount
    this.wary = max(this.amount, dt ? this.wary * exp(-dt * 1.6) : 0)
    const tangled = this.wary > 0 && apart > 0 && right.bend.x - left.bend.x < 0.12
    if (tangled) this.wary = max(this.wary, 0.3)
    else if (this.wary < 0.02) this.wary = 0
    const uncross = tangled && !this.pose.falling ? ramp(0.02, 0.16, apart) : 0
    this.uncross = dt ? mix(this.uncross, uncross, 1 - exp(-dt * 8)) : 0
    const abreast = this.pose.falling ? 0 : level(apart, right.tip.y - left.tip.y)
    this.abreast = dt ? mix(this.abreast, abreast, 1 - exp(-dt * 12)) : abreast
    const offset = (left.tip.x + right.tip.x) * 0.5 - this.pose.pelvis.x
    const paired =
      left.contact && right.contact && left.grip !== 'smear' && right.grip !== 'smear' && apart > 0
        ? abreast *
          ramp(0.14, 0.045, abs(left.tip.y - right.tip.y)) *
          ramp(0.085, 0.04, abs(left.tip.z - right.tip.z))
        : 0
    const turn = Math.sign(offset) * ramp(0.025, 0.085, abs(offset)) * paired
    this.parallel = dt ? mix(this.parallel, turn, 1 - exp(-dt * 7)) : turn
    if (abs(this.parallel) < 0.001) this.parallel = 0
  }

  turn(i: Limb) {
    return this.front === null ? 0 : this.amount * (i === this.front ? -0.25 : 1)
  }

  makeRoom(i: Limb, turn: number, abreast = this.abreast) {
    const s = side(i)
    const straight = s * max(s * turn, mix(-heelSwing, 0.01, abreast))
    return mix(straight, -0.088 * Math.sign(this.parallel) + 0.004 * s, abs(this.parallel))
  }

  beside(i: Limb, x: number) {
    const { contact, tip } = this.pose.limbs[5 - i]
    const gap = side(i) * (x - tip.x)
    return contact ? ramp(0.42, 0.2, gap) * ramp(0, 0.06, gap) : 0
  }

  joins(i: Limb, at: Vector3) {
    const { contact, tip } = this.pose.limbs[5 - i]
    return contact ? level(side(i) * (at.x - tip.x), at.y - tip.y) : 0
  }

  headroom(i: Limb, x: number) {
    return this.raised[i - 2] * ramp(0.12, 0.04, abs(x - this.spots[i - 2].x))
  }

  reserve(i: Limb, at: Vector3) {
    this.spots[i - 2].copy(at)
    this.raised[i - 2] = 0.36
  }

  settle(i: Limb, over: number, dt: number) {
    const k = i - 2
    const { contact, tip } = this.pose.limbs[i]
    if (contact) {
      this.spots[k].copy(tip)
      this.raised[k] = clamp(over, 0, this.beside(i, tip.x) > 0.5 ? 0.5 : this.raised[k])
    } else if (tip.distanceTo(this.spots[k]) > 0.06) this.raised[k] *= exp(-dt * 4)
  }

  blocks(i: Limb, x: number, y: number, z: number) {
    const j = (5 - i) as Limb
    const { contact, tip, end, bend } = this.pose.limbs[j]
    if (!contact) return false
    const gap = side(i) * (x - tip.x)
    if (gap < 0 && z < tip.z - 0.22) return true
    const dx = end.x - tip.x
    const turn = this.makeRoom(j, dx, max(this.abreast, level(gap, y - tip.y)))
    const depth = sqrt(max(0, dx ** 2 + (end.z - tip.z) ** 2 - turn ** 2))
    heel.set(tip.x + turn, end.y, tip.z + depth)
    u.lerpVectors(heel, bend, 0.45)
    return cover(tip, heel, x, y, shoeRoom) > -Infinity || cover(heel, u, x, y, shoeRoom) > -Infinity
  }

  over(i: Limb, x: number, y: number, landing = false) {
    const other = this.pose.limbs[5 - i]
    if (this.front !== i || !other.contact) return -Infinity
    const shoe = cover(other.tip, other.end, x, y, shoeRoom - 0.015, 0)
    return landing
      ? shoe
      : max(shoe, cover(other.tip, other.end, x, y, legRoom), cover(other.end, other.bend, x, y, legRoom))
  }

  through(i: Limb, tip: Vector3, velocity: Vector3) {
    const other = this.pose.limbs[5 - i]
    if (this.front === null || this.front === i || !other.contact) return
    const away = (tip.x - other.tip.x) / 0.21
    if (abs(away) >= 1) return
    const short = other.tip.y - 0.1 + (stepOver + 0.1) * sqrt(1 - away * away) - tip.y
    if (short <= 0) return
    if (away * velocity.x < 0) velocity.x *= ramp(0.05, 0, short)
    velocity.y = max(velocity.y, min(1.3, short * 24))
  }

  crowding(leg: Chain, knee: Vector3, i: Limb) {
    const behind = max(0, min(leg.root.z, leg.end.z) + 0.02 - knee.z)
    const tucked = 9 * this.abreast * behind ** 2
    const wary = max(this.wary, abs(this.parallel))
    if (!wary) return tucked
    const other = this.pose.limbs[5 - i]
    this.thigh.lerpVectors(leg.root, knee, 0.45)
    this.otherThigh.lerpVectors(other.root, other.bend, 0.45)
    const gap = min(
      between(knee, leg.end, other.bend, other.end),
      between(this.thigh, knee, other.bend, other.end),
      between(knee, leg.end, this.otherThigh, other.bend),
      between(this.thigh, knee, this.otherThigh, other.bend),
    )
    const inward = this.uncross * max(0, 0.1 - side(i) * (knee.x - leg.root.x))
    return tucked + 1.8 * inward + 9 * min(1, 2 * wary) * max(0, legRoom + 0.02 - gap) ** 2
  }

  aim(i: Limb, pole: Vector3, high: number) {
    const s = side(i)
    const { root, tip } = this.pose.limbs[i]
    const reaching = max(0.8 * ramp(0.1, 0.34, s * (root.x - tip.x)), 0.35 * this.abreast)
    const k = max(reaching, i === this.front ? this.amount : 0)
    pole.x = mix(pole.x, s * 0.52, k)
    pole.y = mix(pole.y, 0.56 + 0.47 * high, k)
    pole.z = mix(pole.z, 0.24, k)
    if (s * this.parallel < 0) {
      const turn = Math.PI * ramp(0.08, 0.96, abs(this.parallel))
      pole.set(s * Math.cos(turn), 0.25, 0.18 + Math.sin(turn))
    }
  }
}

function level(gap: number, rise: number) {
  return ramp(0.3, 0.17, gap) * ramp(-0.02, 0.06, gap) * ramp(0.34, 0.17, abs(rise))
}

function cover(from: Vector3, to: Vector3, x: number, y: number, room: number, sink = 0.03) {
  const dx = to.x - from.x,
    dy = to.y - from.y
  const length = max(1e-9, dx * dx + dy * dy)
  let t = ((x - from.x) * dx + (y - from.y) * dy) / length
  if (!sink) {
    const dz = to.z - from.z
    const width = room ** 2 - (x - from.x - t * dx) ** 2 - (y - from.y - t * dy) ** 2
    if (width <= 0) return -Infinity
    t += dz * sqrt(width / (length * (length + dz * dz)))
  }
  t = clamp(t)
  const off = (x - from.x - t * dx) ** 2 + (y - from.y - t * dy) ** 2
  return off < room ** 2 ? mix(from.z, to.z, t) + sqrt(room ** 2 - off) - sink : -Infinity
}
