import { Vector2, Vector3 } from 'three'
import { Anatomy, handSpan, reach } from './anatomy'
import { clamp, mix, ramp } from '../../core/math'
import { Granite, type Contact } from '../rock'
import { limbs, side, type Limb, type SoundCue } from '../../core/rig'
import { Balance, holdQuality, plant, takesWeight, type HoldQuality } from './support'
import { canTouch, nearbyTouch } from './touch'
import { followAim } from './steering'
import { passArm, passHand, type Passage } from './mobility'
import { canSwitch } from './footwork'
import { Breathing } from './breath'
import { Draw, seatCam } from './draw'
import { Edging } from './edging'
import { Seat } from './rest'
import { Rise } from './rise'
import { shiftWeight } from './weight'
import { startingStance, type Start } from './starts'

export const step = 1 / 120
const { abs, max, min, exp, sin } = Math

export interface Strand {
  readonly pitons: readonly Vector3[]
  readonly clipped: boolean
  clip(point: Vector3, tie: Vector3): void
  reset(tie: Vector3): void
  step(dt: number, tie: Vector3, velocity: Vector3, takeIn: boolean, resting?: boolean): Vector3
  tension: number
}
export type Feedback = (
  name: SoundCue,
  position: Vector3,
  strength: number,
  i?: Limb,
  quality?: HoldQuality,
) => void
export type Status = 'climbing' | 'resting' | 'falling' | 'caught' | 'sent'
export type Preview = 'out' | 'poor' | 'thin' | 'good'
type Reach = {
  old: Contact | null
  target: Contact | null
  age: number
  released: number
  commit: boolean
  action: 'reach' | 'return' | 'undo' | 'shake' | 'gear' | 'clip'
  replacing?: Contact
  exchange?: Contact
  matching?: boolean
  bracing?: boolean
  handling?: boolean
  hovering?: boolean
  eager?: boolean
  moving?: number
  lift?: number
  passage?: Passage
  draw?: Draw
  seatingFrom?: Vector3
}
const goal = new Vector3(),
  delta = new Vector3()
const targetJoint = new Vector3(),
  headLook = new Vector3(),
  acceleration = new Vector3()
const next = new Vector3(),
  wish = new Vector3(),
  rot = new Vector3()

function sameHold(from: Contact, to: Contact) {
  return takesWeight(from) === takesWeight(to) && from.point.distanceToSquared(to.point) <= 0.013 ** 2
}

export class Climb {
  readonly body: Anatomy
  readonly balance = new Balance()
  readonly velocity = new Vector3()
  readonly lean = new Vector2()
  readonly movements: (Reach | null)[] = [null, null, null, null]
  readonly swing = limbs.map(() => new Vector3())
  readonly angular = new Vector3()
  status: Status = 'climbing'
  time = 0
  moves = 0
  falls = 0
  charge = 0
  charging = false
  private flight = 0
  private noHands = 0
  private dynoTime = 0
  private readonly breathing = new Breathing()
  private readonly edging = new Edging()
  private readonly rise = new Rise()
  private readonly shift = new Vector3()
  private rattle = 0
  private hasCaught = false
  private seat: Seat | null = null
  private relaxed = false
  private readonly previous = new Map<Limb, { from: Contact; to: Contact }>()

  constructor(
    readonly wall: Granite,
    readonly rope: Strand,
    readonly cue: Feedback = () => {},
  ) {
    this.body = new Anatomy(wall.height)
    this.reset()
  }
  get pose() {
    return this.body.pose
  }
  get supports() {
    return this.balance.supports
  }
  get moving() {
    return limbs.find((i) => this.movements[i]) ?? null
  }
  get drawing() {
    const i = this.moving
    return i === null ? undefined : this.movements[i]?.draw
  }
  get trailing() {
    const i = this.rise.trailing
    return i === null || this.supports[i].touch || this.movements[i] ? null : i
  }
  get relaxing() {
    return this.relaxed
  }
  get canRelax() {
    return (
      this.status === 'climbing' &&
      this.dynoTime <= 0 &&
      this.supports.some((s) => s.patch) &&
      !this.movements.some((move) => move?.draw || move?.handling)
    )
  }
  setRelaxing(on: boolean): boolean {
    if (on === this.relaxed) return true
    if (on) {
      if (!this.canRelax) return false
      this.cancelInput()
    }
    this.relaxed = on
    return true
  }
  get needsReset() {
    return this.pose.falling && !this.rope.clipped
  }
  get canSteer() {
    return this.status === 'climbing' || (this.status === 'caught' && !this.needsReset)
  }
  private supportedClip(hand: 0 | 1) {
    const limbs = this.pose.limbs
    const support = limbs[1 - hand]
    return support.contact && support.grip !== 'smear' && (limbs[2].contact || limbs[3].contact)
  }
  get summit() {
    if (this.status !== 'climbing' || this.moving !== null || this.charging) return null
    let best: { hand: 0 | 1; point: Vector3 } | null = null
    let range = Infinity
    for (const point of this.rope.pitons) {
      if (point.y > this.pose.pelvis.y + 1.5) continue
      for (const hand of [0, 1] as const) {
        const distance = this.pose.limbs[hand].root.distanceToSquared(point)
        if (distance > range || !this.supportedClip(hand) || !canTouch(this.body, hand, point)) continue
        best = { hand, point }
        range = distance
      }
    }
    return best
  }

  clipPiton() {
    const target = this.summit
    if (!target) return false
    this.handle(target.hand, target.point)
    const move = this.movements[target.hand]!
    move.action = 'clip'
    move.commit = true
    return true
  }

  private finishClip(i: 0 | 1, move: Reach) {
    if (!this.supportedClip(i) || move.released > 0.85) {
      this.place(i, true)
      return
    }
    const point = move.target!.point
    const arm = this.pose.limbs[i]
    if (arm.contact || arm.tip.distanceToSquared(point) > 0.01 ** 2) return
    arm.tip.copy(point)
    this.movements[i] = null
    this.swing[i].setScalar(0)
    this.rope.clip(point, this.pose.tie)
    this.status = 'sent'
    this.velocity.setScalar(0)
    this.cue('gear', point, 1)
    this.cue('finish', point, 1)
  }

  reset(guest = false, start: Start = 'lower-right') {
    const p = this.pose
    const { x, y, holds } = startingStance(start, guest)
    this.time = this.moves = this.falls = this.flight = this.noHands = this.dynoTime = this.charge = 0
    this.rattle = 0
    this.status = 'climbing'
    this.seat = null
    this.relaxed = false
    this.previous.clear()
    this.hasCaught = this.charging = p.falling = false
    p.effort = p.panic = 0
    this.body.sway.setScalar(0)
    this.lean.setScalar(0)
    this.shift.setScalar(0)
    this.angular.setScalar(0)
    this.velocity.setScalar(0)
    for (const i of limbs) {
      const patch = this.wall.contact(holds[i][0], holds[i][1], i >= 2)
      this.swing[i].setScalar(0)
      this.movements[i] = null
      this.anchor(i, patch)
      p.limbs[i].fatigue = p.limbs[i].load = 0
    }
    this.rise.reset(this.body)
    this.breathing.reset(p, guest)
    p.pelvis.set(x, y, this.body.clearance(x, y) + 0.079)
    this.look()
    this.body.torso(0, headLook, this.velocity, 0)
    this.body.solve(0, 0)
    this.rope.reset(p.tie)
  }

  private anchor(i: Limb, patch: Contact | null) {
    const support = this.supports[i]
    support.set(patch)
    const c = this.pose.limbs[i]
    c.contact = !!support.patch
    c.cam = null
    c.strain = 0
    if (!c.contact) c.load = 0
    c.hang = 0
    c.grip = support.patch?.grip ?? 'none'
    if (patch) {
      this.swing[i].setScalar(0)
      c.tip.copy(patch.point)
      c.normal.copy(patch.normal)
    } else this.swing[i].copy(this.velocity)
  }

  private lose(i: Limb) {
    const l = this.pose.limbs[i]
    if (l.contact) this.cue('slip', l.tip, 0.41 + 0.5 * l.fatigue, i)
    this.anchor(i, null)
    this.movements[i] = null
    if (!this.supports.some((s) => s.patch)) this.relaxed = false
  }

  letGo() {
    if (this.status === 'sent' || this.seat) return
    this.relaxed = false
    this.previous.clear()
    for (const i of limbs) {
      this.anchor(i, null)
      this.movements[i] = null
    }
    this.charging = false
    this.charge = 0
  }

  preview(i: Limb, contact: Contact | null): Preview {
    if (!contact) return 'out'
    const a = this.pose.limbs[i]
    const point = contact.point
    if (abs(point.x) > 1.78 || point.y > 5.6 || point.y < -2.25) return 'out'
    if (
      i >= 2 &&
      (abs(point.x - this.body.toeX(i, point.x)) > 0.004 ||
        point.y > this.body.maxToeHeight(i, point.x) + 0.004 ||
        this.body.stride.blocks(i, point.x, point.y, point.z))
    )
      return 'out'
    this.body.joint(i, point, targetJoint)
    const range = a.root.distanceTo(targetJoint)
    const lower = i < 2 ? 0.158 : 0.279
    const extra = Math.max(0.096, Math.min(0.18, this.velocity.y * 0.18))
    if (range > reach[i] + extra || range < lower - 0.168) return 'out'
    if (!takesWeight(contact)) return 'poor'

    return holdQuality(i, contact) === 'poor' || range > reach[i] - 0.008 || range < lower + 0.01
      ? 'thin'
      : 'good'
  }

  lift(i: Limb, hovering = false) {
    if (!this.canSteer || this.moving !== null) return
    this.relaxed = false
    const old = this.supports[i].touch
    const { root, tip } = this.pose.limbs[i]
    const target = old ?? (hovering ? this.wall.contact(tip.x, max(tip.y, root.y - 0.87), i >= 2) : null)
    this.movements[i] = { old, target, age: 0, commit: false, released: 0, action: 'reach', hovering }
  }
  reopen(i: Limb) {
    if (this.status !== 'climbing') return null
    const move = this.movements[i]
    if (move) {
      if (!move.commit || move.action !== 'reach' || !move.target) return null
      this.relaxed = false
      move.commit = move.bracing = false
      move.target = move.exchange ?? move.target
      move.exchange = undefined
      move.matching = false
      move.passage = undefined
      move.hovering = true
      move.released = 0
      return move.target.point
    }
    const hold = this.supports[i].touch
    if (!hold) return null
    const offered = this.moving
    if (offered !== null) {
      const next = this.movements[offered]!
      if (!next.hovering || (next.old && next.target !== next.old) || next.draw) return null
      if (next.old) this.anchor(offered, next.old)
      this.movements[offered] = null
    }
    this.lift(i, true)
    const adjustment = this.movements[i]!
    const previous = this.previous.get(i)
    if (previous?.to === hold) adjustment.replacing = previous.from
    return hold.point
  }
  aim(i: Limb, target: Contact | null) {
    const move = this.movements[i]
    if (move?.action !== 'reach' || move.commit) return
    move.hovering = false
    move.eager = true
    move.target = target
  }
  ease() {
    const move = this.moving === null ? null : this.movements[this.moving]
    if (move) move.eager = false
  }
  place(i: Limb, cancel = false) {
    const move = this.movements[i]
    if (!move || (move.commit && !cancel)) return
    if (move.draw) {
      if (!cancel) return
      move.draw.cancelPass()
      move.draw = undefined
      this.pose.limbs[i].cam = null
    }
    if (cancel) {
      move.exchange = undefined
      move.matching = false
      if (this.supports[i].touch || !move.old) {
        this.supports[i].share = 1
        this.movements[i] = null
        return
      }
      move.action = 'return'
      move.bracing = false
      move.target = move.old
    }
    move.hovering = false
    move.commit = true
    move.released = 0
    if (move.action !== 'reach' || !move.target) this.swing[i].setScalar(0)
  }

  undo() {
    if (this.status !== 'climbing') return
    const active = this.moving
    if (active !== null) {
      if (this.movements[active]!.action === 'reach') this.place(active, true)
      return
    }
    const latest = Array.from(this.previous).at(-1)
    if (!latest) return
    const [limb, { from, to }] = latest
    if (this.supports[limb].touch !== to) return
    this.lift(limb)
    this.undoPlacement(limb, from)
  }

  private undoPlacement(limb: Limb, from: Contact) {
    this.previous.delete(limb)
    const move = this.movements[limb]!
    move.action = 'undo'
    move.target = from
    this.place(limb)
  }

  shakeOut() {
    if (
      this.status !== 'climbing' ||
      this.moving !== null ||
      this.velocity.lengthSq() > 0.065 ||
      this.supports.some((s) => !s.patch || s.fraction > 0.86 || s.overload > 0)
    )
      return
    const [l, r] = this.pose.limbs
    const i = l.fatigue - l.load / 2400 >= r.fatigue - r.load / 2400 ? 0 : 1
    this.lift(i)
    const move = this.movements[i]!
    move.action = 'shake'
    move.target = null
  }

  drawCam(i: 0 | 1, slot: number, hook: Vector3, aim: Contact) {
    if (this.moving === null) this.lift(i)
    const move = this.movements[i]!
    move.age = 0
    move.draw = new Draw(i, slot, hook, this.pose, move.old)
    move.target = aim
  }

  passCam(to: 0 | 1): boolean {
    return this.drawing?.pass(this, to) ?? false
  }

  private exchangeCam(move: Reach, draw: Draw) {
    const from = draw.hand
    const pass = draw.exchange(this)
    if (!pass) return
    this.anchor(from, pass.hold)
    this.anchor(pass.to, null)
    this.pose.limbs[pass.to].cam = draw.slot
    this.movements[from] = null
    this.movements[pass.to] = move
    move.old = pass.returnTo
    move.target = pass.aim
    move.replacing = undefined
  }

  handle(i: 0 | 1, point: Vector3) {
    if (this.moving === null) this.lift(i)
    const move = this.movements[i]
    if (!move || (move.commit && !move.handling)) return
    move.seatingFrom = move.draw && this.pose.limbs[i].tip.clone()
    move.draw = undefined
    this.pose.limbs[i].cam = null
    move.handling = true
    move.commit = false
    move.released = 0
    move.action = 'gear'
    move.age = 0
    move.target = { ...this.wall.contact(point.x, point.y, false), point }
  }

  sit(guide: Vector3) {
    const [l, r, a, b] = this.supports
    const left = l.patch ?? this.movements[0]?.old
    const right = r.patch ?? this.movements[1]?.old
    const hand = this.moving
    if (
      this.status !== 'climbing' ||
      (hand !== null && !this.movements[hand]?.handling) ||
      !left ||
      !right ||
      !takesWeight(left) ||
      !takesWeight(right) ||
      left.grip === 'smear' ||
      right.grip === 'smear' ||
      !a.patch ||
      !b.patch ||
      this.velocity.lengthSq() > 0.095 ||
      guide.y < this.pose.tie.y + 0.18
    )
      return false
    this.relaxed = false
    this.movements.fill(null)
    this.cancelInput()
    const seat = new Seat(this.pose, guide, [left, right], this.wall, hand === 0 || hand === 1 ? hand : null)
    this.seat = seat
    this.shift.setScalar(0)
    seat.adjust(0, goal)
    this.status = 'resting'
    this.anchor(seat.braced, seat.braces[seat.braced])
    this.anchor(seat.loose, null)
    for (const a of this.pose.limbs) a.strain = 0
    this.pose.panic = 0
    this.noHands = this.dynoTime = 0
    this.angular.setScalar(0)
    return true
  }

  stand() {
    const seat = this.seat
    if (!seat || seat.returning) return false
    seat.returning = true
    this.returnTo(seat.loose, seat.hands[seat.loose])
    return true
  }

  private returnTo(i: Limb, target: Contact, grace = 0) {
    this.movements[i] = { old: null, target, age: 0, commit: true, released: -grace, action: 'return' }
    this.swing[i].setScalar(0)
  }

  private rest(dt: number, seat: Seat) {
    const p = this.pose
    const sit = seat.adjust(dt, goal)
    const { loose, braced } = seat
    p.limbs[braced].tip.copy(seat.braces[braced].point)
    if (seat.swapping && !this.movements[loose]) this.returnTo(loose, seat.braces[loose])
    this.body.project(goal)
    this.velocity.subVectors(goal, p.pelvis).multiplyScalar((1 - exp(-dt * 16)) / dt)
    p.pelvis.addScaledVector(this.velocity, dt)
    this.body.sway.lerp(rot.set(0.121 * sit, 0, 0), 1 - exp(-dt * 9))
    p.effort *= exp(-dt * 3)
    this.look()
    this.body.torso(dt, headLook, this.velocity, this.time)
    const force = this.rope.step(dt, p.tie, this.velocity, true, !seat.returning)
    for (const i of limbs) {
      const a = p.limbs[i]
      a.load = i < 2 ? 0 : max(0, 726 - force.y) * 0.5
      a.fatigue = max(0, a.fatigue - dt * (i === loose ? 0.19 : i === braced ? 0.12 : 0.09))
      if (i === loose && !a.contact) {
        if (!this.movements[i]) seat.shake(this.swing[i], a.fatigue, dt)
        this.reachFor(i, dt)
      }
    }
    if (seat.swapping && this.supports[loose].touch) {
      seat.loose = braced
      seat.age = 0
      this.anchor(braced, null)
    } else if (seat.returning && !seat.weight && this.moving === null) {
      this.anchor(braced, seat.hands[braced])
      this.status = 'climbing'
      this.seat = null
    }
    this.body.solve(dt, this.time, this.supports)
  }

  cancelInput(undoAdjustment = false) {
    const i = this.moving
    if (i !== null) {
      const move = this.movements[i]!
      if (!move.commit && !move.handling) {
        if (undoAdjustment && move.replacing && !move.draw) this.undoPlacement(i, move.replacing)
        else this.place(i, true)
      }
    }
    this.lean.setScalar(0)
    this.charge = 0
    this.charging = false
  }

  push() {
    if (!this.charging) return
    this.relaxed = false
    this.charging = false
    let strength = 0
    for (const i of [2, 3]) {
      const a = this.pose.limbs[i],
        support = this.supports[i].patch
      if (support) strength += support.purchase * clamp((0.962 - a.end.distanceTo(a.root)) * 2.84)
    }
    const speed = (0.47 + 1.82 * this.charge) * min(1, strength)
    if (speed > 0.18) {
      this.velocity.y += speed
      this.velocity.x += this.lean.x * speed * 0.39
      this.dynoTime = 0.27
      this.cue('push', this.pose.pelvis, clamp(speed / 2))
    }
    this.charge = 0
  }

  private look() {
    const p = this.pose
    headLook.set(p.pelvis.x + 0.16, p.pelvis.y + 1.19, -0.04)
    for (const i of limbs) {
      const move = this.movements[i]
      if (move?.draw) headLook.copy(p.limbs[i].tip)
      else if (move?.target) headLook.copy(move.target.point)
    }
  }

  private stride(dt: number) {
    for (const i of limbs) {
      const move = this.movements[i]
      if (!move) continue
      move.age += dt
      if (move.draw?.ready) return this.exchangeCam(move, move.draw)
      if ((move.action === 'shake' && move.age > 0.86) || (move.action === 'gear' && move.age > 0.29))
        this.place(i, true)
      if (move.commit && !this.rise.helps(i)) move.released += dt
      const support = this.supports[i]
      if (support.touch) {
        support.share = 1 - ramp(0, 0.032, move.age)
        if (!support.patch || !support.share) this.anchor(i, null)
      }
      if (move.matching && move.target && !support.touch) this.body.stride.reserve(i, move.target.point)
    }
  }

  private landed(i: Limb, move: Reach, target: Contact) {
    const to = move.action === 'reach' ? plant(i, target) : target
    this.anchor(i, to)
    this.movements[i] = null
    if (move.action === 'undo') {
      if (move.old && takesWeight(move.old)) this.moves = max(0, this.moves - 1)
      return
    }
    if (move.action !== 'reach') return
    if (i === this.rise.foot && this.rise.hold && sameHold(this.rise.hold, to)) return
    if (move.old && sameHold(move.old, to)) {
      const previous = this.previous.get(i)
      if (previous?.to === move.old) previous.to = to
      return
    }
    const from = move.replacing ?? move.old
    this.previous.delete(i)
    if (move.replacing) {
      if (move.old && takesWeight(move.old)) this.moves--
      if (sameHold(move.replacing, to)) return
    }
    if (from) this.previous.set(i, { from, to })
    this.moves++
    if (to !== target) this.cue('slip', to.point, 0.34, i, 'poor')
    else this.cue(i < 2 ? 'hand' : 'foot', to.point, clamp(0.42 + move.age * 0.58), i, holdQuality(i, to))
  }

  private reachFor(i: Limb, dt: number) {
    const p = this.pose,
      a = p.limbs[i],
      m = this.movements[i],
      hand = i < 2
    const s = side(i),
      vel = this.swing[i],
      to = m?.target

    if (m?.draw) {
      if (m.draw.follow(p, m.age, dt, m.target, this.wall.height)) this.cue('gear', a.tip, 0.45)
      return
    }
    if (m?.seatingFrom && m.action === 'gear' && to)
      return seatCam(a, m.seatingFrom, to, m.age, dt, this.wall.height)
    if (hand && !to && !a.hang && !p.falling) vel.z = max(vel.z, 0.86)
    a.hang = hand && !to ? min(1, a.hang + dt * 3.8) : max(0, a.hang - dt * 4.5)
    const point = a.hang ? a.end : a.tip
    const crossing = hand && to && !a.hang && m.action === 'reach' && !m.commit && !m.hovering
    if (crossing && m.lift) point.z -= m.lift
    else if (m?.lift) m.lift = 0
    if (to) {
      if (!hand && m.action === 'reach' && !m.hovering) this.body.stepTarget(i, to.point, wish)
      else wish.copy(to.point)
      if (a.hang) {
        this.body.joint(i, to.point, wish)
        const around = ramp(0.24, 0.86, a.hang)
        wish.x += s * max(0, 0.25 - s * (wish.x - a.root.x)) * around
        wish.z = mix(wish.z, a.root.z + 0.14, around)
      } else if (
        hand &&
        m.action === 'reach' &&
        !m.bracing &&
        !m.hovering &&
        (!m.commit || this.preview(i, to) === 'out')
      ) {
        if (crossing) m.passage = passArm(a, p.limbs[1 - i], wish, s, reach[i] + handSpan, m.passage)
        this.body.limitHandAim(i, wish)
      }
      const d = point.distanceTo(wish)
      wish.z += m.commit ? 0.072 * ramp(0.018, 0.23, d) : 0.026 + 0.045 * ramp(0.04, 0.19, d)
      if (m.action === 'reach' || !m.commit) {
        m.moving = vel.length() > 0.35 ? (m.moving ?? 0) + dt : max(0, (m.moving ?? 0) - 4 * dt)
        followAim(i, vel, delta.subVectors(wish, point), dt, m.moving)
        if (!hand && s * vel.x < 0 && wish.y < point.y) {
          const above = point.y - this.body.maxToeHeight(i, point.x)
          vel.x *= ramp(0.06, 0, above)
        }
        a.normal.lerp(to.normal, 1 - exp(-dt * 20)).normalize()
      } else {
        delta
          .subVectors(wish, point)
          .multiplyScalar(19)
          .clampLength(0, hand ? 2.95 : 2.55)
        vel.lerp(delta, 1 - exp(-dt * 32))
      }
    } else {
      if (hand) {
        const sweep = ramp(-0.49, -0.13, a.end.y - a.root.y)
        wish
          .copy(a.root)
          .add(
            delta.set(
              s * (p.falling ? 0.26 : 0.105 + 0.155 * sweep),
              clamp(-0.46 - this.velocity.y * 0.18, -0.55, 0.58),
              p.falling ? 0.07 : 0.005 + 0.15 * sweep,
            ),
          )
        if (!p.falling) {
          const { root, bend } = p.limbs[i + 2]
          const t = clamp((s * (point.x - root.x)) / max(0.1, s * (bend.x - root.x)))
          const dy = point.y - mix(root.y, bend.y, t),
            back = mix(root.z, bend.z, t)
          const pass = ramp(0.45, 0.21, dy)
          const swinging = ramp(-0.53, -0.31, point.y - a.root.y)
          const high = ramp(-0.5, -0.26, bend.y - a.root.y)
          const room = 0.155 + 0.084 * high + 0.205 * swinging
          wish.z += pass * max(0, back + room - wish.z)
          if (dy > 0) {
            const clear = ramp(back + 0.195, back + 0.34, point.z)
            vel.y = max(vel.y, this.velocity.y - 10 * max(0, dy - 0.222) - 2.4 * clear)
          }
        }
        if (m?.action === 'shake') {
          wish.x += s * (0.061 + 0.085 * sin(m.age * 28))
          wish.y += 0.048 + 0.075 * sin(m.age * 32)
        }
      } else {
        wish.copy(a.root).add(delta.set(s * (p.falling ? 0.145 : 0.392), -0.806, 0.056))
      }
      const trailing = i === this.rise.trailing && !p.falling
      if (trailing) this.rise.trail(i, a.root, wish)
      vel.addScaledVector(delta.subVectors(wish, point), dt * (p.falling ? 28 : trailing ? 17 : 53))
      vel.y -= dt * 4.9
      vel.lerp(this.velocity, 1 - exp(-dt * (p.falling ? 5 : hand ? 11.5 : 9)))
    }
    if (!hand && to) this.body.advanceShoe(i, vel, dt, m.commit || !!m.hovering)
    else {
      point.addScaledVector(vel, dt)
      const rock = this.wall.height(point.x, point.y) + (a.hang ? 0.052 : m && !m.commit ? 0.012 : 0)
      if (point.z < rock) {
        point.z = rock + 0.0005
        vel.z = max(0, vel.z)
      }
      if (crossing) {
        const from = m.old?.point ?? a.root
        const lateral = abs(vel.x) > 0.4 || abs(to.point.x - from.x) > abs(to.point.y - from.y) * 0.5
        const lift = m.lift ?? 0
        const arc = lateral ? passHand(a, p.limbs[1 - i], vel, lift) : 0
        m.lift = lift + clamp(arc - lift, -1.9 * dt, 2.8 * dt)
        point.z += m.lift
      }
    }
    if (!m?.commit || m.action === 'clip') return
    if (m.exchange && to) {
      const other = (5 - i) as Limb
      if (this.supports[other].patch !== m.exchange || m.released > 0.72) {
        this.place(i, true)
      } else if (a.tip.distanceToSquared(to.point) < 0.045 ** 2 && canSwitch(this, i, m.exchange)) {
        this.anchor(other, null)
        this.previous.delete(other)
        this.swing[other].set(side(other) * 1.45, 0.85, 1.4)
        m.target = m.exchange
        m.exchange = undefined
        m.released = 0
      }
      return
    }
    const close = to && to.point.distanceTo(a.tip) < (m.bracing ? 0.012 : 0.006)
    if (close) {
      const candidate = this.preview(i, to)
      if (
        this.seat ||
        (candidate !== 'out' &&
          (candidate !== 'poor' || !p.falling) &&
          (m.bracing || a.root.distanceTo(targetJoint) <= reach[i] + 0.008) &&
          a.root.distanceTo(targetJoint) > (hand ? 0.158 : 0.279))
      ) {
        this.landed(i, m, to)
        return
      }
    }
    const missed = (close && !takesWeight(to)) || m.released > 0.72
    if (to && m.action === 'reach' && !m.bracing && !p.falling) {
      const blocked =
        m.released > 0.32 &&
        m.released - dt <= 0.32 &&
        (!hand || !takesWeight(to)) &&
        a.tip.distanceTo(to.point) < 0.11 &&
        !canTouch(this.body, i, to.point)
      if (missed || blocked) {
        const at = hand && this.preview(i, to) !== 'out' ? to.point : a.tip
        const touch = nearbyTouch(this.body, this.wall, i, at)
        if (touch) {
          m.target = touch
          m.bracing = true
          m.released = 0
          return
        }
      }
    }
    if (!to || missed) {
      if (m.action === 'reach') this.cue('slip', a.tip, 0.49, i)
      this.movements[i] = null
    }
  }

  private stance(dt: number) {
    const p = this.pose
    let hx = 0,
      hy = 0,
      fx = 0,
      fy = 0,
      hands = 0,
      feet = 0,
      split = 0,
      depth = 0
    for (const i of limbs) {
      const s = this.supports[i],
        m = this.movements[i]

      const settling = m?.hovering || m?.action === 'return' || m?.action === 'undo'
      const beside = i < 2 || s.patch || settling ? null : m ? m.action === 'reach' && m.target : s.touch
      const joining = beside
        ? 0.8 * (m?.matching ? 1 : this.body.stride.joins(i, beside.point)) * (m ? ramp(0.02, 0.3, m.age) : 1)
        : 0
      const patch = s.patch ?? (settling ? m.target : joining ? beside : null)
      if (!patch || !(joining || takesWeight(patch)) || (m?.hovering && i === this.rise.trailing)) continue
      const w = m?.hovering ? 1 : joining || s.share,
        a = patch.point
      depth += w * a.z
      if (i < 2) {
        hx += (a.x - side(i) * 0.19) * w
        hy += a.y * w
        hands += w
      } else {
        fx += (a.x - side(i) * 0.171) * w
        fy += a.y * w
        feet += w
        split += side(i) * a.y
      }
    }
    if (hands + feet < 0.001) return goal.copy(p.pelvis)
    const footShare = 0.55 * min(1, feet),
      handShare = 0.45 * min(1, hands)
    const w = footShare / (footShare + handShare)
    hx /= max(0.001, hands)
    hy /= max(0.001, hands)
    fx /= max(0.001, feet)
    fy /= max(0.001, feet)
    const stagger = clamp(feet - 1) * clamp(split, -0.55, 0.55)
    const x = mix(hx, fx, w + 0.121 * clamp(feet - 1) * clamp(hands - 1)) - 0.165 * stagger
    const y = mix(hy - mix(1.016, 0.924, clamp(feet)), fy + 0.632, w)
    const stand = 0.11 * clamp(feet - 1) * ramp(0.49, 0.27, y - fy)
    const tall = feet
      ? this.body.stride.amount * max(0, min(fy + 0.64, hands ? hy - 0.5 : fy) - y - stand)
      : 0
    goal.set(x + this.lean.x * 0.239, y + stand + tall + 0.25 * this.lean.y - 0.148 * this.charge, 0)
    if (this.relaxed && feet) {
      goal.x += clamp((fx - x) * 0.4, -0.06, 0.06)
      goal.y -= 0.065
    }
    const shoe = this.movements[2] ?? this.movements[3]
    for (const i of limbs) {
      const m = this.movements[i]
      if (m?.hovering || (m?.action === 'reach' && shoe?.action === 'return')) continue
      const target = m?.target ?? (this.supports[i].patch ? null : this.supports[i].touch)
      if (!target) continue
      const a = p.limbs[i]
      const at = i >= 2 && m?.action === 'reach' ? this.body.stepTarget(i, target.point, wish) : target.point
      this.body.joint(i, at, targetJoint)
      delta.subVectors(targetJoint, a.root)
      const d = delta.length()
      const inside = (i < 2 ? 0.193 : 0.324) - d
      const f = m ? (m.draw ? ramp(0.48, 0.95, m.age) : ramp(0.02, 0.2, m.age)) : 1
      if (i >= 2 && hands) {
        const high = ramp(hy - 0.71, hy - 0.63, at.y)
        const rise = min(hy - 0.53 + 0.028 * high, at.y + 0.2) - goal.y
        goal.y += max(0, rise) * f
      }
      if (i >= 2 && inside > 0) {
        goal.x -= side(i) * inside * 0.86 * f
        goal.y += inside * 0.87 * f
      } else {
        const shift = inside > 0 ? -inside : max(0, d - reach[i] + 0.135)
        goal.addScaledVector(delta, f * clamp(shift / max(0.02, d), -0.65, 0.38))
      }
    }
    this.rise.shape(goal)
    const crossing = 0.06 * this.body.stride.amount
    const offset = (this.relaxed && feet ? 0.29 : 0.341 - 0.08 * this.rise.lean) + crossing
    const stanceDepth = depth / (feet + hands) + offset + 0.032 * abs(this.lean.x) - 0.061 * this.lean.y
    goal.z = max(
      this.body.clearance(goal.x, goal.y) + this.rise.clearance(0.038) + 0.5 * crossing,
      stanceDepth,
    )
    this.body.project(goal, this.supports)
    shiftWeight(this, goal, this.shift, dt)
    return goal
  }

  private dynamics(dt: number, feet: number, hands: number) {
    const p = this.pose,
      supported = hands + feet > 0
    const v = this.velocity,
      body = this.body
    const rope = this.rope.step(dt, p.tie, v, supported && hands > 0 && !p.falling)
    if (!supported && !p.falling) {
      this.relaxed = false
      this.shift.setScalar(0)
      this.previous.clear()
      this.movements.fill(null)
      for (const a of p.limbs) a.cam = null
      this.status = 'falling'
      this.falls++
      this.flight = 0
      this.hasCaught = false
    }
    p.falling = !supported
    if (p.falling) this.rise.reset(this.body)
    if (supported) {
      this.status = 'climbing'
      const launching = this.dynoTime > 0
      const dest = this.stance(dt)
      acceleration
        .subVectors(dest, p.pelvis)
        .multiplyScalar(launching ? 23 : 94)
        .addScaledVector(v, launching ? -1.7 : -17)
        .clampLength(0, 9.7)
      if (launching) acceleration.y -= 6
    } else {
      acceleration.setScalar(0)
      this.flight += dt
      if (!this.hasCaught && this.rope.tension > 480 && this.flight > 0.066) {
        this.cue('catch', p.tie, clamp(this.rope.tension / 1700 + 0.32))
        this.hasCaught = true
      }
      if (this.hasCaught && this.flight > 0.47) this.status = 'caught'
    }
    this.balance.resolve(dt, p, body.com, acceleration, rope, this.relaxed, body.stride.amount)
    v.addScaledVector(acceleration, dt)
    if (!supported) v.multiplyScalar(exp(-dt * (0.024 + 0.23 * clamp(this.rope.tension / 750))))
    else if (!hands && v.z > 0) v.z *= exp(-dt * 3 * feet)
    next.copy(p.pelvis).addScaledVector(v, dt)
    if (supported) {
      const removed = body.project(next, this.supports)
      if (removed.lengthSq() > 1e-12) {
        removed.normalize()
        v.addScaledVector(removed, -max(0, v.dot(removed)))
      }
    } else {
      const z = body.clearance(next.x, next.y)
      if (next.z < z) {
        next.z = z
        v.z = max(0.012, -v.z * 0.17)
        v.x *= 0.965
      }
    }
    p.pelvis.copy(next)
    const imbalance = this.balance.moment
    rot.copy(imbalance).multiplyScalar(-0.088)
    const k = supported ? 86 : 27
    this.angular
      .addScaledVector(rot, dt)
      .addScaledVector(body.sway, -dt * k)
      .multiplyScalar(exp(-dt * (supported ? 10 : 4)))
    body.sway.addScaledVector(this.angular, dt).clampLength(0, supported ? 0.238 : 0.435)
    if (this.rattle <= 0 && v.lengthSq() > 0.56) {
      this.cue('gear', p.pelvis, clamp(0.37 * v.length()))
      this.rattle = 0.53
    }
  }

  tick(dt = step) {
    const p = this.pose
    this.time += dt
    this.breathing.update(p, this.time, dt)
    if (this.status === 'sent') {
      p.effort *= exp(-dt)
      p.panic = 0
      for (const a of p.limbs) a.strain = 0
      this.look()
      this.body.torso(dt, headLook, this.velocity, this.time)
      this.body.solve(dt, this.time)
      this.rope.step(dt, p.tie, this.velocity, true)
      return
    }
    if (this.seat) return this.rest(dt, this.seat)
    if (this.relaxed && (this.charging || this.lean.lengthSq())) this.relaxed = false
    if (this.charging) this.charge = min(1, this.charge + dt * 1.84)
    this.dynoTime = max(0, this.dynoTime - dt)
    this.rattle -= dt
    this.stride(dt)
    const shoe = this.rise.update(this, dt)
    if (shoe === 'lift') this.anchor(this.rise.foot!, null)
    if (shoe === 'return') this.returnTo(this.rise.foot!, this.rise.hold!, 0.4)
    let hands = 0,
      feet = 0,
      pulling = false
    for (const i of limbs) {
      if (!p.limbs[i].contact) continue
      if (i < 2) {
        hands++
        if (p.limbs[i].grip !== 'smear') pulling = true
      } else feet++
    }
    this.dynamics(dt, feet, hands)

    if (pulling) this.noHands = 0
    else {
      const arm = this.movements[0] ?? this.movements[1]
      const braced = feet === 2 && (this.supports[0].touch || this.supports[1].touch)
      if (!braced || arm?.action !== 'reach' || !arm.target || arm.age > 2.5)
        this.noHands += (dt * max(0, -this.balance.moment.x) * (braced ? 0.6 : 1)) / 81
    }
    this.look()
    this.body.torso(dt, headLook, this.velocity, this.time)
    let danger = hands + feet > 0 ? 1 : 0
    for (const i of limbs) {
      const a = p.limbs[i],
        support = this.supports[i]
      if (!a.contact) {
        if (support.touch) {
          const at = support.touch.point
          if (!p.falling && !support.slips(!canTouch(this.body, i, at), dt)) {
            a.tip.copy(at)
            continue
          }
          this.anchor(i, null)
        }
        this.reachFor(i, dt)
        continue
      }
      const length = this.body.joint(i, a.tip, targetJoint).distanceTo(a.root)
      const lost = support.warn(a, length - reach[i], this.noHands, dt, !hands && feet === 1, this.relaxed)
      if (!pulling || i < 2) danger = min(danger, support.slipping)
      if (lost) this.lose(i)
    }
    const warning = 0.25 * ramp(0.05, 0.2, danger) + 0.75 * ramp(0.36, 0.98, danger)
    p.panic = max(warning, p.panic * exp(-dt * 8))
    if (p.panic < 0.001) p.panic = 0
    this.edging.update(this, dt)
    this.body.solve(dt, this.time, this.supports, this.movements[0] ?? this.movements[1], this.edging)

    for (const i of [0, 1] as const) {
      const move = this.movements[i]
      if (move?.action === 'clip') this.finishClip(i, move)
    }
  }
}
