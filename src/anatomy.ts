import { Euler, Quaternion, Vector3 } from 'three'
import { clamp, mix, ramp } from './core/math'

import { limbs, Pose, side } from './core/rig'
import type { Chain, Limb, RockHeight } from './core/rig'

const { max, min, sin, sqrt } = Math
export const upper = [0.311, 0.311, 0.437, 0.437]
export const lower = [0.264, 0.264, 0.423, 0.423]
export const reach = [0.572, 0.572, 0.856, 0.856]
const folded = [0.161, 0.161, 0.287, 0.287]
// Keep the ankle below the hip socket on a loaded shoe. Higher steps
// require the pelvis to rise and rotate around the supporting leg first.
export const footDrop = 0.11

const q = new Quaternion(),
  rotation = new Euler()
const axis = new Vector3(),
  pole = new Vector3(),
  perpendicular = new Vector3()
const towards = new Vector3(),
  correction = new Vector3(),
  alongLimb = new Vector3()
const palm = new Vector3(),
  offset = new Vector3(),
  handSpan = 0.155

function elbowPole(side: number) {
  // Let loaded arms hang under their grip. A cross-body reach needs a
  // little more space beside the chest than a straight pull on a crack.
  const cross = max(0, -axis.x * side)
  pole.set(side * (0.59 + 0.68 * cross), -1.15, 0.28)
  pole.addScaledVector(axis, -pole.dot(axis))
  if (pole.lengthSq() < 0.0016) pole.set(side, 0, 0).addScaledVector(axis, -side * axis.x)
  pole.normalize()
}

function orient(out: Quaternion, x: number, y: number, z: number, k: number) {
  q.setFromEuler(rotation.set(x, y, z, 'YXZ'))
  out.slerp(q, k)
}

/** Joint frames, not clips. Bone lengths and fingertip/toe offsets are independent. */
export class Anatomy {
  readonly pose = new Pose()
  readonly com = new Vector3()
  readonly sway = new Vector3()
  private readonly clavicles = [new Vector3(), new Vector3()]
  private sideBend = 0
  private readonly poles = limbs.map((i) => new Vector3(side(i), i < 2 ? -0.8 : 0, 0.06).normalize())
  private readonly wrists = [new Vector3(), new Vector3()]
  private readonly previous = new Vector3()
  constructor(private readonly h: RockHeight) {}

  // Support a torso of finite width at the hip, shoulder and helmet.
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

  // Convert the rock point at the pads into a wrist or ankle, without
  // changing the contact. Fingers can curl, shoes can turn on the toe.
  joint(i: Limb, tip: Vector3, out: Vector3) {
    const a = this.pose.limbs[i]
    const s = side(i)
    if (i < 2) {
      // First estimate the elbow on the longer shoulder-to-PAD chain. Its
      // forearm gives the wrist a natural approach, even across the chest.
      // This same prediction is used to judge reach before lifting a hand.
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
      // A jam uses more of the hand's fixed span in the depth of the crack.
      let rise = 0.074
      offset.z = max(offset.z, rise / handSpan)
      offset.setLength(handSpan)
      for (let k = 0; k < 3; k++) {
        if (offset.z < rise) {
          const ratio = sqrt((handSpan ** 2 - rise ** 2) / max(1e-9, offset.x ** 2 + offset.y ** 2))
          offset.set(offset.x * ratio, offset.y * ratio, rise)
        }
        const x = tip.x + offset.x,
          y = tip.y + offset.y
        // A wrist over a narrow crack bridges both lips, not just the
        // recessed triangle at the centre of the hand.
        const edge = max(this.h(x - 0.032, y), this.h(x + 0.032, y), this.h(x, y - 0.03))
        rise = min(
          0.141,
          max(
            rise,
            this.h(x, y) + 0.039 - tip.z,
            edge + 0.034 - tip.z,
            this.h(tip.x + 0.5 * offset.x, tip.y + 0.5 * offset.y) + 0.031 - tip.z,
          ),
        )
        if (offset.z >= rise - 0.0001) break
      }
      out.copy(tip).add(offset)
    } else {
      const dx = clamp((a.root.x - tip.x) * 0.265 - 0.008 * s, -0.143, 0.143)
      const heel = sqrt(0.177 ** 2 - dx * dx)
      out.set(tip.x + dx, tip.y + 0.074, tip.z + heel)
    }
    return out
  }

  // Slide each shoulder blade around the ribs in chest space. Raising a hand
  // rotates the collarbone up; reaching across the face brings it forward.
  // A weighted pull draws the shoulder back, independently of the other arm.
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

  // Follow the hands with the thorax and head; turn the pelvis independently
  // to clear a high knee. In flight the same frames respond to angular motion.
  torso(dt: number, look: Vector3, velocity: Vector3, time: number) {
    const p = this.pose,
      [l, r, a, b] = p.limbs
    const k = dt ? 1 - expDecay(dt, 10) : 1
    const free = p.falling,
      move = free ? 0.17 : 1
    const highFoot = clamp((b.tip.y - a.tip.y) * move, -0.55, 0.55)
    // Hike only the hip above a very high step. Six degrees of pelvic roll
    // lifts that socket about a centimetre while lowering the supporting side.
    const hike = (foot: Chain) => ramp(-0.24, -0.11, foot.tip.y - p.pelvis.y)
    const roll = free ? 0 : 0.105 * (hike(b) - hike(a))
    // A swinging hand no longer steers the whole upper body.
    const left = mix(l.tip.y, p.pelvis.y + 0.44, l.hang),
      right = mix(r.tip.y, p.pelvis.y + 0.44, r.hang)
    const highHand = clamp((right - left) * move, -0.55, 0.55)
    const centre = (mix(l.tip.x - p.pelvis.x, -0.18, l.hang) + mix(r.tip.x - p.pelvis.x, 0.18, r.hang)) * 0.5
    const lean = clamp(centre * 0.39 * move, -0.14, 0.14) + this.sway.z * 0.35
    const close = clamp((1.02 + p.pelvis.y - (left + right) * 0.5) * 3.6)
    const pitch =
      clamp((this.h(p.pelvis.x, p.pelvis.y + 0.44) - p.pelvis.z + 0.244) * 0.39, -0.098, 0.07) +
      0.15 * close * move
    const twist = clamp(0.08 + highFoot * 0.42 + highHand * 0.9 - centre * 0.71 * move, -0.54, 0.54)
    orient(
      p.pelvisQ,
      free ? 0.2 + this.sway.x : 0.064 + this.sway.x,
      0.98 * highFoot + this.sway.y,
      0.22 * highFoot + roll + this.sway.z,
      k,
    )
    orient(
      p.chestQ,
      free ? -0.04 + this.sway.x : pitch,
      twist + this.sway.y,
      0.31 * highHand - lean + 0.021 * sin(time * 1.4) * p.effort,
      k,
    )
    p.chest
      .set(0, 0.425 + 0.0035 * p.breath, 0)
      .applyQuaternion(p.chestQ)
      .add(p.pelvis)
    this.sideBend = mix(this.sideBend, 0.121 * highHand, k)
    p.chest.x += this.sideBend
    p.neck.set(0, 0.123, -0.018).applyQuaternion(p.chestQ).add(p.chest)
    p.head.set(0, 0.122, -0.023).applyQuaternion(p.chestQ).add(p.neck)
    p.head.z = max(this.h(p.head.x, p.head.y) + 0.152, p.head.z)
    towards.subVectors(look, p.head)
    orient(
      p.headQ,
      free ? clamp(0.22 * velocity.y - 0.25, -0.68, 0.48) : clamp(0.53 * towards.y - 0.13, -0.67, 0.5),
      clamp(-towards.x * 1.23 + 0.18 * twist, -1.05, 1.05),
      -0.086 * highHand + 0.17 * this.sway.z,
      k,
    )
    p.tie.set(0, 0.1, -0.16).applyQuaternion(p.pelvisQ).add(p.pelvis)
    for (const i of limbs) {
      if (i < 2) this.shoulder(i, dt)
      else
        p.limbs[i].root
          .set(side(i) * 0.09, 0, 0)
          .applyQuaternion(p.pelvisQ)
          .add(p.pelvis)
    }
  }

  // Gauss-Seidel projection in pelvis space; anchors remain fixed in the world.
  // Returns the displacement so the dynamics can account for a taut limb.
  project(position: Vector3) {
    const p = this.pose
    this.previous.copy(position)
    for (let n = 0; n < 4; n++) {
      for (const i of limbs) {
        const c = p.limbs[i]
        if (!c.contact) continue
        this.joint(i, c.tip, towards)
        correction.subVectors(c.root, p.pelvis).add(position).sub(towards)
        const d = correction.length()
        if (d > reach[i] || d < folded[i])
          position.addScaledVector(correction, (clamp(d, folded[i], reach[i]) - d) / max(0.001, d))
        if (i >= 2) position.y = max(position.y, c.tip.y + footDrop + p.pelvis.y - c.root.y)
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
    // A clear elbow is insufficient if the forearm intersects a cross-joint.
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

  // Choose an elbow plane that clears the whole flake, then approach it on
  // the joint circle. A purely local search can trap an elbow in a fissure
  // and drive it above the wrist as the shoulder rises past the grip.
  private swivel(i: Limb, radius: number, dt: number) {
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
    if (arm && !c.hang && !this.pose.falling) {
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
        const discomfort =
          0.036 * (1 - palm.dot(alongLimb)) +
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
    }
    const want = clamp(desired * (1 - expDecay(dt, arm ? 19 : 22)), -limit, limit)
    const cost = (turn: number) => {
      position(turn)
      const depth = this.penetration(c, towards, arm)
      const movement = radius * (0.048 * (turn - want) ** 2 + 0.014 * (1 - Math.cos(turn - desired)))
      if (arm) {
        const wall = this.h(towards.x, towards.y) + 0.08 - towards.z
        if (c.hang && !this.pose.falling) {
          // An open knee can leave the middle of the thigh directly under
          // the dropping elbow, even when the knee itself is well clear.
          alongLimb.subVectors(opposite.bend, opposite.root)
          const t = clamp(correction.subVectors(towards, opposite.root).dot(alongLimb) / upper[i + 2] ** 2)
          const gap = correction.addScaledVector(alongLimb, -t).length()
          return movement + max(0, wall, depth) + 1.8 * max(0, 0.159 - gap) ** 2
        }
        return movement + max(0, wall, depth) + 0.35 * max(0, towards.y - c.end.y + 0.07) ** 2
      }
      // Leave room for the elbow and sleeve on the same side of a high step.
      // Keep the knee outside the forearm rather than threading through it.
      const room = max(0, 0.185 - towards.distanceTo(opposite.bend))
      return (
        movement + max(0, depth + 0.007) + 0.5 * max(0, c.end.y + 0.12 - towards.y) ** 2 + 1.7 * room ** 2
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
    memory.multiplyScalar(Math.cos(chosen)).addScaledVector(perpendicular, sin(chosen)).normalize()
    c.bend.addScaledVector(memory, radius)
  }

  solve(dt: number, time: number) {
    const p = this.pose
    // Segment-weighted COM. Distal weights also give a free flagging leg
    // a lever arm instead of pretending all the mass lives at the pelvis.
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
      if (c.hang) {
        // Withdraw from the actual lip before the trailing fingers sweep
        // down over it, without shortening the palm to clear the surface.
        const w = this.wrists[i]
        c.end.z = max(c.end.z, this.h(c.end.x - w.x, c.end.y - w.y) + w.z + 0.012)
      } else this.joint(i, c.tip, c.end)
      if (hand && !c.hang) {
        const wrist = this.wrists[i]
        wrist.lerp(offset.subVectors(c.end, c.tip), dt ? 1 - expDecay(dt, 65) : 1).setLength(handSpan)
        c.end.copy(c.tip).add(wrist)
      }
      axis.subVectors(c.end, c.root)
      const length = max(0.0001, axis.length())
      axis.multiplyScalar(1 / length)
      const d = clamp(length, folded[i], a + b - (c.hang ? 0.005 : 0.0001))
      if (d !== length) {
        if (!c.contact && !c.hang) c.tip.addScaledVector(axis, d - length)
        c.end.addScaledVector(axis, d - length)
      }
      // Law of cosines, intersection circle of the two limb spheres.
      const along = (a * a + d * d - b * b) / (2 * d)
      const radius = sqrt(max(0, a * a - along * along))
      if (hand) {
        elbowPole(s)
        const shake = c.fatigue * c.fatigue * (0.042 * sin(51 * time + i * 3) + 0.02 * sin(37 * time))
        pole.z += shake
        if (c.hang) pole.set(s * 0.58, -0.89, 0.87)
        if (p.falling) pole.set(s * 0.72, -0.39, 0.88)
      } else {
        const high = clamp((c.tip.y - p.pelvis.y + 0.8) * 1.65)
        // As the ankle rises, bring the knee up alongside the ribs instead
        // of rotating it below the ankle and folding the shin backwards.
        pole.set(s * (0.74 + 0.13 * high), 0.11 + 0.29 * high, -0.26 + 0.39 * high)
        if (p.falling) pole.set(s * 0.52, 0.2, -0.84)
      }
      // Parallel transport a remembered bend plane at near-singular poses.
      pole.addScaledVector(axis, -pole.dot(axis))
      if (pole.lengthSq() < 0.005) pole.copy(this.poles[i])
      pole.normalize()
      c.bend.copy(c.root).addScaledVector(axis, along)
      this.swivel(i, radius, dt)
      if (c.hang) {
        // The forearm leads a loose hand, with a little follow-through.
        // Rock-facing palm clearance only applies when reaching for a hold.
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
