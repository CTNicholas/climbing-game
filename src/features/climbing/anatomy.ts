import { Euler, Quaternion, Vector3 } from 'three'
import { clamp, mix, ramp } from '../../core/math'

import { heelRise, heelSpan, limbs, Pose, side } from '../../core/rig'
import type { Chain, Limb, RockHeight } from '../../core/rig'
import type { Draw } from './draw'
import { Crossover } from './crossover'
import type { Edging } from './edging'
import type { Support } from './support'
import { Gaze } from './gaze'
import { armCost, clearSleeve, crossedArms, crossTurn, kneeCost } from './mobility'

const { cos, max, min, sin, sqrt } = Math
export const upper = [0.311, 0.311, 0.437, 0.437]
export const lower = [0.264, 0.264, 0.423, 0.423]
export const reach = [0.572, 0.572, 0.856, 0.856]
export const handSpan = 0.155
export const shoeSpeed = 2.2
const fastShoe = 2.6
const folded = [0.161, 0.161, 0.287, 0.287]
const footDrop = 0.11
const hipTurn = 1.7

const q = new Quaternion(),
  rotation = new Euler()
const axis = new Vector3(),
  pole = new Vector3(),
  perpendicular = new Vector3()
const towards = new Vector3(),
  correction = new Vector3(),
  alongLimb = new Vector3()
const palm = new Vector3(),
  offset = new Vector3()
const back = new Vector3(),
  sole = new Vector3()

function elbowPole(side: number) {
  const cross = max(0, -axis.x * side)
  pole.set(side * (0.59 + 0.68 * cross), -1.15, 0.28)
  pole.addScaledVector(axis, -pole.dot(axis))
  if (pole.lengthSq() < 0.0016) pole.set(side, 0, 0).addScaledVector(axis, -side * axis.x)
  pole.normalize()
}

function elbowRoom(arm: Chain, hip: Vector3, side: number) {
  const rise = arm.tip.y - hip.y
  return (
    ramp(0.45, 0.15, side * (arm.tip.x - hip.x)) *
    ramp(0.44, 0.7, rise) *
    ramp(1.15, 0.91, rise) *
    (1 - arm.hang)
  )
}

function orient(out: Quaternion, x: number, y: number, z: number, k: number, limit = Infinity) {
  q.setFromEuler(rotation.set(x, y, z, 'YXZ'))
  const angle = out.angleTo(q)
  out.slerp(q, angle * k > limit ? limit / angle : k)
}

export class Anatomy {
  readonly pose = new Pose()
  readonly com = new Vector3()
  readonly sway = new Vector3()
  readonly heelLift = [0, 0]
  readonly stride = new Crossover(this.pose)
  private readonly gaze = new Gaze()
  private readonly clavicles = [new Vector3(), new Vector3()]
  private sideBend = 0
  private readonly poles = limbs.map((i) => new Vector3(side(i), i < 2 ? -0.8 : 0, 0.06).normalize())
  private readonly wrists = [new Vector3(), new Vector3()]
  private readonly heels = [0, 0]
  private readonly previous = new Vector3()
  constructor(private readonly h: RockHeight) {}

  clearance(x: number, y: number) {
    const h = this.h
    return max(
      h(x, y) + 0.203,
      h(x - 0.113, y) + 0.186,
      h(x + 0.113, y) + 0.186,
      h(x, y + 0.3) + 0.211,
      h(x - 0.16, y + 0.45) + 0.19,
      h(x + 0.16, y + 0.45) + 0.19,
      h(x, y + 0.52) + 0.225,
      h(x, y + 0.7) + 0.224,
    )
  }

  joint(i: Limb, tip: Vector3, out: Vector3, braced = false, followElbow = false) {
    const a = this.pose.limbs[i]
    const s = side(i)
    if (i < 2) {
      const distance = max(0.0001, axis.subVectors(tip, a.root).length())
      axis.normalize()
      elbowPole(s)
      const arm = upper[i],
        forearm = lower[i]
      const chord = clamp(
        0.406 + (distance - 0.49) * 0.048,
        forearm - handSpan + 0.006,
        min(forearm + handSpan - 0.002, arm + distance - 0.001),
      )
      const along = clamp((distance * distance + arm * arm - chord * chord) / (2 * distance), -arm, arm)
      offset
        .copy(axis)
        .multiplyScalar(along - distance)
        .addScaledVector(pole, sqrt(max(0, arm * arm - along * along)))
        .normalize()
      const dx = clamp((a.root.x - tip.x) * 1.42 + s * 0.19, -0.76, 0.76)
      palm.set(dx, -sqrt(1 - dx * dx), 0.51)
      offset.lerp(palm.normalize(), 0.38).normalize()
      if (followElbow) {
        palm.subVectors(a.bend, tip).normalize()
        offset.lerp(palm, 0.78 * ramp(0.91, 0.48, offset.dot(palm))).normalize()
      }

      let rise = braced ? 0.018 : 0.074
      if (followElbow && !a.contact) rise -= 0.06 * ramp(0.045, 0.125, tip.z - this.h(tip.x, tip.y))
      offset.z = braced ? 0 : max(offset.z, rise / handSpan)
      offset.setLength(handSpan)
      for (let k = 0; k < 3; k++) {
        if (offset.z < rise) {
          const ratio = sqrt((handSpan ** 2 - rise ** 2) / max(1e-9, offset.x ** 2 + offset.y ** 2))
          offset.set(offset.x * ratio, offset.y * ratio, rise)
        }
        const x = tip.x + offset.x,
          y = tip.y + offset.y

        const edge = max(this.h(x - 0.032, y), this.h(x + 0.032, y), this.h(x, y - 0.03))
        rise = min(
          0.141,
          max(
            rise,
            this.h(x, y) + (braced ? 0.034 : 0.039) - tip.z,
            edge + (braced ? 0.029 : 0.034) - tip.z,
            this.h(tip.x + 0.5 * offset.x, tip.y + 0.5 * offset.y) + 0.031 - tip.z,
          ),
        )
        if (offset.z >= rise - 0.0001) break
      }
      out.copy(tip).add(offset)
    } else {
      const lift = this.heelLift[i - 2]
      const rise = lift ? heelRise * cos(lift) + heelSpan * sin(lift) : heelRise
      const span = this.shoeSpan(i)
      const width = Math.abs(a.root.x - tip.x)
      const wide = ramp(0.43, 0.71, width) * ramp(-0.56, -0.24, tip.y - a.root.y)
      const swing = lift ? 0.8 * span : max(0.143 - 0.088 * wide, width - 0.73)
      const pivot = 0.143 * this.stride.turn(i) * (this.stride.front === 2 ? -1 : 1)
      let turn = clamp((a.root.x - tip.x) * 0.265 - 0.008 * s + pivot, -min(0.143, swing), min(0.143, swing))
      turn = this.stride.makeRoom(i, turn)
      let clear = 0
      for (let k = 0; k < 6; k++) {
        const dx = k ? (clear + turn) * 0.5 : turn
        const heel = sqrt(span ** 2 - dx * dx)
        if (
          tip.z + 0.5 * heel < this.h(tip.x + 0.5 * dx, tip.y + 0.5 * rise) + 0.026 ||
          tip.z + heel < this.h(tip.x + dx, tip.y + rise) + 0.04
        ) {
          turn = dx
        } else {
          clear = dx
          if (!k) break
        }
      }
      out.set(tip.x + clear, tip.y + rise, tip.z + sqrt(span ** 2 - clear * clear))
    }
    return out
  }

  private shoeSpan(i: Limb) {
    const lift = this.heelLift[i - 2]
    return lift ? heelSpan * cos(lift) - heelRise * sin(lift) : heelSpan
  }

  private shoulder(i: Limb, dt: number) {
    const p = this.pose,
      c = p.limbs[i],
      s = side(i)
    towards
      .subVectors(c.tip, p.chest)
      .applyQuaternion(q.copy(p.chestQ).invert())
      .sub(offset.set(s * 0.183, 0.04, -0.005))
    const stretch = ramp(0.37, 0.71, towards.length())
    const up = ramp(-0.12, 0.63, towards.y),
      across = ramp(0.01, 0.41, -s * towards.x)
    const forward = ramp(0.06, 0.48, -towards.z)
    const load = clamp(c.load / 360)
    const lift =
      up * (0.052 + 0.012 * stretch) -
      0.009 -
      (0.009 * load + 0.008 * (1 - stretch)) * (1 - up) -
      0.013 * c.hang
    const slide = 0.045 * forward * stretch + 0.028 * across - 0.03 * load - 0.012 * c.hang
    const width = 0.03 + sqrt(0.153 ** 2 - lift ** 2 - slide ** 2) - 0.012 * across
    const clavicle = this.clavicles[i]
    clavicle.lerp(offset.set(s * width, 0.04 + lift, -0.005 - slide), dt ? 1 - expDecay(dt, 15) : 1)
    c.root.copy(clavicle).applyQuaternion(p.chestQ).add(p.chest)
    c.root.z = max(c.root.z, this.h(c.root.x, c.root.y) + 0.102)
  }

  torso(dt: number, look: Vector3, velocity: Vector3, time: number) {
    const p = this.pose,
      [l, r, a, b] = p.limbs
    const k = dt ? 1 - expDecay(dt, 10) : 1
    const free = p.falling,
      move = free ? 0.17 : 1
    const highFoot = clamp((b.tip.y - a.tip.y) * move, -0.55, 0.55)
    this.stride.update(dt)
    const across = this.stride.amount * (this.stride.front === 2 ? 1 : -1)

    const hike = (foot: Chain) => ramp(-0.24, -0.11, foot.tip.y - p.pelvis.y)
    const roll = free ? 0 : 0.105 * (hike(b) - hike(a))
    const raised = highFoot > 0 ? b.tip : a.tip
    const spread = Math.sign(highFoot) * (raised.x - p.pelvis.x)
    const opening = ramp(-0.47, -0.14, raised.y - p.pelvis.y) * ramp(0.02, 0.34, spread)

    const left = mix(l.tip.y, p.pelvis.y + 0.44, l.hang),
      right = mix(r.tip.y, p.pelvis.y + 0.44, r.hang)
    const highHand = clamp((right - left) * move, -0.55, 0.55)
    const centre = (mix(l.tip.x - p.pelvis.x, -0.18, l.hang) + mix(r.tip.x - p.pelvis.x, 0.18, r.hang)) * 0.5
    const lean = clamp(centre * 0.39 * move, -0.14, 0.14) + this.sway.z * 0.35
    const close = clamp((1.02 + p.pelvis.y - (left + right) * 0.5) * 3.6)
    const pitch =
      clamp((this.h(p.pelvis.x, p.pelvis.y + 0.44) - p.pelvis.z + 0.244) * 0.39, -0.098, 0.07) +
      0.15 * close * move +
      0.17 * max(elbowRoom(l, p.pelvis, -1), elbowRoom(r, p.pelvis, 1))
    const twist = clamp(0.08 + highFoot * 0.42 + highHand * 0.9 - centre * 0.71 * move, -0.54, 0.54)
    const turn = free ? 0 : crossTurn(r, p.pelvis, 1, look) - crossTurn(l, p.pelvis, -1, look)
    const shift = move * (0.68 * sin(time * 0.75 + 0.31 * sin(time * 1.33)) + 0.32 * sin(time * 1.51))
    orient(
      p.pelvisQ,
      free ? 0.2 + this.sway.x : 0.064 + this.sway.x,
      (free ? 0.98 : mix(0.24, -0.36, opening)) * highFoot +
        0.6 * across -
        0.54 * this.stride.parallel +
        this.sway.y,
      0.22 * highFoot + roll + this.sway.z,
      k,
      free || !dt ? Infinity : hipTurn * dt,
    )
    orient(
      p.chestQ,
      free ? -0.04 + this.sway.x : pitch + Math.abs(turn) * 0.13,
      twist * (1 - Math.abs(turn)) + 0.61 * turn + 0.16 * across + this.sway.y + 0.009 * shift,
      0.31 * highHand - lean + (0.009 + 0.004 * p.effort) * shift,
      k,
    )
    p.chest
      .set(0, 0.425 + 0.00085 * p.breath, 0)
      .applyQuaternion(p.chestQ)
      .add(p.pelvis)
    this.sideBend = mix(this.sideBend, 0.121 * highHand, k)
    p.chest.x += this.sideBend
    this.gaze.update(p, look, velocity.y, this.h, dt)
    p.tie.set(0, 0.1, -0.16).applyQuaternion(p.pelvisQ).add(p.pelvis)
    for (const i of limbs) {
      if (i < 2) this.shoulder(i, dt)
      else
        p.limbs[i].root
          .set(side(i) * 0.09, 0, 0)
          .applyQuaternion(p.pelvisQ)
          .add(p.pelvis)
    }
    for (const i of [2, 3] as const) {
      const { x, y } = p.limbs[i].tip
      this.stride.settle(i, y - this.stepHeight(i, x, p.pelvis, 0.52), dt)
    }
  }

  limitHandAim(i: Limb, aim: Vector3) {
    const { root } = this.pose.limbs[i]
    const across = ramp(0.2, 0.45, side(i) * (root.x - aim.x))
    for (let pass = 0; pass < 2; pass++) {
      const wrist = this.joint(i, aim, towards)
      const distance = wrist.distanceTo(root)
      if (distance <= reach[i]) break
      const excess = 1 - reach[i] / distance
      aim.x += (root.x - wrist.x) * excess
      aim.y += (root.y - wrist.y) * excess
      const front = this.h(aim.x, aim.y)
      aim.z = mix(front, max(front, aim.z + (root.z - wrist.z) * excess), across)
    }
  }

  toeX(i: Limb, x: number) {
    const s = side(i)
    return s * max(s * x, s * this.pose.pelvis.x - 0.54)
  }

  private stepHeight(i: Limb, x: number, centre: Vector3, crossing: number) {
    const { pelvis, limbs } = this.pose
    const hip = limbs[i].root
    const s = side(i)
    const width = s * (hip.x - pelvis.x)
    const rise = hip.y - pelvis.y
    const slope = clamp(rise / max(0.001, width), 0, 0.3)
    const spread = s * (x - centre.x)
    const extension = max(0, spread - width - folded[i])
    return centre.y + rise - footDrop - crossing * ramp(0.35, -0.18, spread) + slope * extension
  }

  maxToeHeight(i: Limb, x: number, centre = this.pose.pelvis) {
    const alone = this.stepHeight(i, x, centre, 0.52)
    const beside = this.stride.beside(i, x)
    const high = this.stepHeight(i, x, centre, 0.16)
    const matched = min(this.pose.limbs[5 - i].tip.y + 0.02, high)
    return max(min(high, alone + this.stride.headroom(i, x)), mix(alone, matched, beside))
  }

  stepTarget(i: Limb, at: Vector3, out: Vector3) {
    const x = this.toeX(i, at.x)
    const y = min(at.y, this.maxToeHeight(i, x))
    return out.set(x, y, x === at.x && y === at.y ? at.z : this.h(x, y))
  }

  advanceShoe(i: Limb, velocity: Vector3, dt: number, landing: boolean) {
    const { end, root, tip } = this.pose.limbs[i]
    if (!landing) {
      const distance = towards.subVectors(end, root).addScaledVector(velocity, dt).length()
      const correction = clamp(distance, folded[i] + 0.012, reach[i] - 0.008) - distance
      if (correction) {
        const top = max(shoeSpeed, velocity.length())
        velocity.addScaledVector(towards, correction / (distance * dt)).clampLength(0, top)
      }
    }
    this.stride.through(i, tip, velocity)
    const x = tip.x + velocity.x * dt
    const y = tip.y + velocity.y * dt
    const dx = end.x - tip.x
    const dy = end.y - tip.y
    const dz = end.z - tip.z
    const floor = max(
      this.h(x, y) + (landing ? 0 : 0.012),
      this.h(x + 0.5 * dx, y + 0.5 * dy) + 0.012 - 0.5 * dz,
      this.h(x + dx, y + dy) + 0.024 - dz,
      this.stride.over(i, x, y, landing),
      landing ? -Infinity : this.stride.over(i, x + dx, y + dy) - dz,
    )
    const rise = (floor - tip.z) / dt
    if (rise > shoeSpeed) velocity.set(0, 0, shoeSpeed)
    else velocity.z = max(velocity.z, rise)
    const along = Math.hypot(velocity.x, velocity.y)
    const spare = sqrt(max(0, fastShoe ** 2 - velocity.z ** 2))
    if (along > spare) {
      velocity.x *= spare / along
      velocity.y *= spare / along
    }
    tip.addScaledVector(velocity, dt)
  }

  project(position: Vector3, supports?: readonly Support[]) {
    const p = this.pose
    this.previous.copy(position)
    for (let n = 0; n < 4; n++) {
      for (const i of limbs) {
        const c = p.limbs[i]
        const tip = c.contact ? c.tip : supports?.[i].touch?.point
        if (!tip) continue
        this.joint(i, tip, towards)
        correction.subVectors(c.root, p.pelvis).add(position).sub(towards)
        const d = correction.length()
        if (d > reach[i] || d < folded[i])
          position.addScaledVector(correction, (clamp(d, folded[i], reach[i]) - d) / max(0.001, d))
        if (i >= 2) position.y += max(0, tip.y - this.maxToeHeight(i, tip.x, position))
      }
      position.z = max(position.z, this.clearance(position.x, position.y))
    }
    return this.previous.sub(position)
  }

  private penetration(c: Chain, bend: Vector3, arm: boolean) {
    const r = arm ? 0.067 : 0.079
    const { x, y, z } = bend
    let worst =
      max(this.h(x, y) + r, this.h(x - 0.62 * r, y) + 0.8 * r, this.h(x + 0.62 * r, y) + 0.8 * r) - z

    for (let i = 1; i <= 2; i++) {
      const f = i / 3
      alongLimb.lerpVectors(bend, c.root, f)
      worst = max(worst, this.h(alongLimb.x, alongLimb.y) + r - alongLimb.z)
      alongLimb.lerpVectors(bend, c.end, f)
      const taper = arm ? mix(r, 0.039, f) : r * (1 - 0.23 * f)
      worst = max(worst, this.h(alongLimb.x, alongLimb.y) + taper - alongLimb.z)
    }
    return worst
  }

  private swivel(i: Limb, radius: number, dt: number, tremor: number, crossed: number) {
    const c = this.pose.limbs[i],
      memory = this.poles[i],
      arm = i < 2,
      s = side(i)
    const opposite = this.pose.limbs[arm ? i + 2 : i - 2]
    if (!dt) memory.copy(pole)
    memory.addScaledVector(axis, -memory.dot(axis))
    if (memory.lengthSq() < 1e-6) memory.copy(pole)
    memory.normalize()
    perpendicular.crossVectors(axis, memory)
    const angle = Math.atan2(perpendicular.dot(pole), memory.dot(pole))
    const limit = dt ? min(Math.PI, ((arm ? 3.8 : 4.4) * dt) / max(0.001, radius)) : Math.PI
    const position = (turn: number) => {
      towards
        .copy(c.bend)
        .addScaledVector(memory, Math.cos(turn) * radius)
        .addScaledVector(perpendicular, sin(turn) * radius)
    }
    let desired = angle
    const reaching = arm && !c.hang && !this.pose.falling
    if (reaching) {
      palm.subVectors(c.end, c.tip).normalize()
      let best = Infinity
      for (let j = -8; j <= 8; j++) {
        const turn = angle + j * 0.25
        position(turn)
        const across = (towards.x - c.root.x) * s
        const high = max(0, towards.y - c.end.y + 0.15)
        const crowd = dt ? max(0, 0.19 - towards.distanceTo(opposite.bend)) : 0
        const clearance = this.penetration(c, towards, true)
        alongLimb.subVectors(towards, c.end).normalize()
        const sideways = palm.x * alongLimb.y - palm.y * alongLimb.x
        const wrist = palm.dot(alongLimb)
        const discomfort =
          armCost(this.pose, c, towards, wrist, crossed) +
          0.036 * (1 - wrist) +
          0.043 * sideways ** 2 +
          1.6 * high ** 2 +
          0.9 * max(0, -across - 0.014) ** 2 +
          0.34 * max(0, across - 0.186) ** 2 +
          1.6 * crowd ** 2
        const cost =
          discomfort +
          max(0, clearance + 0.012) * 2 +
          0.008 * (1 - Math.cos(turn - angle)) +
          0.003 * (1 - Math.cos(turn))
        if (cost < best) {
          best = cost
          desired = Math.atan2(sin(turn), Math.cos(turn))
        }
      }
    } else if (!arm) {
      back.set(0, 0, 1).applyQuaternion(this.pose.pelvisQ)
      sole.subVectors(c.tip, c.end).normalize()
    }
    const want = clamp(desired * (1 - expDecay(dt, arm ? 19 : 22)), -limit, limit)
    const guide = arm ? 0 : ramp(0.16, 0.8, -s * this.stride.parallel)
    const spread = arm ? 0 : ramp(0.48, 0.7, Math.abs(c.tip.x - c.root.x))
    const cost = (turn: number) => {
      position(turn)
      const depth = this.penetration(c, towards, arm)
      const movement = radius * (0.048 * (turn - want) ** 2 + 0.014 * (1 - Math.cos(turn - desired)))
      if (arm) {
        const wall = this.h(towards.x, towards.y) + 0.08 - towards.z
        if (c.hang && !this.pose.falling) {
          alongLimb.subVectors(opposite.bend, opposite.root)
          const t = clamp(correction.subVectors(towards, opposite.root).dot(alongLimb) / upper[i + 2] ** 2)
          const gap = correction.addScaledVector(alongLimb, -t).length()
          return movement + max(0, wall, depth) + 1.8 * max(0, 0.159 - gap) ** 2
        }
        const room = reaching
          ? armCost(
              this.pose,
              c,
              towards,
              palm.dot(alongLimb.subVectors(towards, c.end).normalize()),
              crossed,
            )
          : 0
        return movement + room + max(0, wall, depth) + 0.35 * max(0, towards.y - c.end.y + 0.07) ** 2
      }

      const room = max(0, 0.185 - towards.distanceTo(opposite.bend))
      const foldedHigh = max(0, towards.y - max(c.root.y + 0.222, c.end.y + 0.15))
      return (
        movement +
        guide * radius * (turn - desired) ** 2 +
        max(0, depth + 0.007) +
        (5 + 15 * spread) * max(0, c.end.y + 0.15 - towards.y) ** 2 +
        6 * foldedHigh ** 2 +
        1.7 * room ** 2 +
        (this.pose.falling ? 0 : kneeCost(c, towards, back, sole)) +
        this.stride.crowding(c, towards, i)
      )
    }
    let chosen = want,
      best = cost(want)
    const count = dt ? 4 : 30
    for (let j = -count; j <= count; j++) {
      const turn = (j * limit) / count,
        score = cost(turn)
      if (score < best) {
        best = score
        chosen = turn
      }
    }
    if (tremor) position(chosen + (tremor * (arm ? 0.014 : 0.019)) / max(0.068, radius))
    memory.multiplyScalar(Math.cos(chosen)).addScaledVector(perpendicular, sin(chosen)).normalize()
    if (tremor && this.penetration(c, towards, arm) < 0.002) c.bend.copy(towards)
    else c.bend.addScaledVector(memory, radius)
  }

  solve(
    dt: number,
    time: number,
    supports?: readonly Support[],
    handMove?: { draw?: Draw; commit: boolean } | null,
    edging?: Edging,
  ) {
    const p = this.pose
    const draw = handMove?.draw
    const crossed = handMove?.commit || (p.limbs[0].contact && p.limbs[1].contact) ? crossedArms(p) : 0

    this.com
      .copy(p.pelvis)
      .multiplyScalar(0.255)
      .addScaledVector(p.chest, 0.239)
      .addScaledVector(p.head, 0.08)
    for (const i of limbs) {
      const c = p.limbs[i],
        hand = i < 2,
        s = side(i)
      const a = upper[i],
        b = lower[i]
      const tremor = c.strain
        ? c.strain * (0.7 * sin(time * (hand ? 45 : 34) + i * 2.1) + 0.3 * sin(time * 57 - i * 1.7))
        : 0
      const braced = hand && (c.grip === 'smear' || (!c.contact && !!supports?.[i].touch))
      if (c.hang) {
        const w = this.wrists[i]
        c.end.z = max(c.end.z, this.h(c.end.x - w.x, c.end.y - w.y) + w.z + 0.012)
      } else this.joint(i, c.tip, c.end, braced, dt > 0 && !braced && !draw)
      if (!hand) {
        const heel = this.heels[i - 2]
        const yaw = Math.atan2(c.end.x - c.tip.x, c.end.z - c.tip.z)
        const turn = dt ? clamp(yaw, heel - 7 * dt, heel + 7 * dt) : yaw
        this.heels[i - 2] = turn
        const span = this.shoeSpan(i)
        c.end.x = c.tip.x + span * sin(turn)
        c.end.z = c.tip.z + span * cos(turn)
        edging?.tilt(i, c, this.h)
      } else if (!c.hang) {
        const wrist = this.wrists[i]
        offset.subVectors(c.end, c.tip)
        if (draw?.hand === i && draw.atBelt) offset.lerp(palm.set(s * 0.11, 0.107, 0.032), draw.atBelt)
        wrist.lerp(offset, dt ? 1 - expDecay(dt, braced ? 26 : 65) : 1).setLength(handSpan)
        if (braced) {
          const span = towards.subVectors(c.root, c.tip).length()
          const along = min(handSpan, (span ** 2 + handSpan ** 2 - reach[i] ** 2) / (2 * max(span, 0.001)))
          towards.normalize()
          if (wrist.dot(towards) < along) {
            wrist.projectOnPlane(towards).setLength(sqrt(max(0, handSpan ** 2 - along ** 2)))
            wrist.addScaledVector(towards, along)
          }
        }
        c.end.copy(c.tip).add(wrist)
      }
      if (tremor) {
        offset.subVectors(c.end, c.tip)
        const span = offset.length()
        offset.x += tremor * (hand ? 0.006 : 0.009)
        c.end.copy(c.tip).add(offset.setLength(span))
      }
      axis.subVectors(c.end, c.root)
      const length = max(0.0001, axis.length())
      axis.multiplyScalar(1 / length)
      const d = clamp(length, folded[i], a + b - (c.hang ? 0.005 : 0.0001))
      if (d !== length) {
        if (!c.contact && !c.hang) c.tip.addScaledVector(axis, d - length)
        c.end.addScaledVector(axis, d - length)
      }

      const along = (a * a + d * d - b * b) / (2 * d)
      const radius = sqrt(max(0, a * a - along * along))
      if (hand) {
        elbowPole(s)
        if (c.hang) pole.set(s * 0.58, -0.89, 0.87)
        if (p.falling) pole.set(s * 0.72, -0.39, 0.88)
      } else {
        const high = clamp((c.tip.y - p.pelvis.y + 0.8) * 1.65)

        pole.set(s * (0.74 + 0.13 * high), 0.11 + 0.29 * high, -0.26 + 0.39 * high)
        this.stride.aim(i, pole, high)
        if (p.falling) pole.set(s * 0.52, 0.2, -0.84)
      }

      pole.addScaledVector(axis, -pole.dot(axis))
      if (pole.lengthSq() < 0.005) pole.copy(this.poles[i])
      pole.normalize()
      c.bend.copy(c.root).addScaledVector(axis, along)
      this.swivel(i, radius, dt, tremor, crossed)
      if (hand && !c.hang && !c.contact && !braced && !draw && !p.falling)
        clearSleeve(c, p.limbs[1 - i], this.h, a, b)
      if (c.hang) {
        const wrist = this.wrists[i]
        offset.subVectors(c.bend, c.end).setLength(handSpan)
        wrist.lerp(offset, 1 - expDecay(dt, 30)).setLength(handSpan)
        c.tip.copy(c.end).sub(wrist)
      }
      this.com
        .addScaledVector(c.root, hand ? 0.012 : 0.064)
        .addScaledVector(c.bend, hand ? 0.021 : 0.066)
        .addScaledVector(c.end, hand ? 0.014 : 0.036)
    }
  }
}

function expDecay(dt: number, hz: number) {
  return Math.exp(-dt * hz)
}
