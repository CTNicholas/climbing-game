import { Vector2, type Vector3 } from 'three'
import type { Climb } from './climb'
import { clamp, ramp } from '../../core/math'
import { type Contact } from '../rock'
import { limbs, side, type Limb } from '../../core/rig'
import { shoeSpeed } from './anatomy'
import { holdQuality, takesWeight } from './support'
import { nearbyTouch } from './touch'

export function followAim(i: Limb, velocity: Vector3, offset: Vector3, dt: number) {
  const desired = offset.multiplyScalar(32).clampLength(0, i < 2 ? 2.38 : shoeSpeed)
  velocity.lerp(desired, 1 - Math.exp(-dt * 46)).clampLength(0, desired.length())
}

export function suggest(game: Climb, last: Limb | null, skipLast = false) {
  let best = -Infinity,
    pick: Limb = 0
  for (const i of limbs) {
    if (skipLast && i === last) continue
    const c = game.pose.limbs[i],
      hand = i < 2
    if (!c.contact) return i
    const behind = c.root.y + (hand ? 0.24 : -0.42) - c.tip.y
    const crossed = hand ? Math.max(0, side(i) * (c.root.x - c.tip.x)) : 0
    const cost = 0.24 * game.supports[i].fraction + c.load / 4200
    const score = behind + crossed * 0.46 + 0.18 * c.fatigue - cost - (i === last ? 0.19 : 0)
    if (score > best) {
      best = score
      pick = i
    }
  }
  return pick
}

export class Steering {
  manual: Limb | null = null
  private last: Limb | null = null
  private travel = 0
  private offset = new Vector2()
  private pending: { target: Contact | null; released: boolean } | null = null
  private readonly crossed = {
    good: { lip: null as Contact | null, time: 0 },
    medium: { lip: null as Contact | null, time: 0 },
  }
  constructor(
    private game: Climb,
    private readonly nearby?: (target: Contact, below: boolean) => Iterable<Contact>,
  ) {}

  get selected() {
    return this.manual ?? this.game.moving ?? suggest(this.game, this.last)
  }
  get live() {
    const i = this.game.moving
    if (i === null) return null
    const m = this.game.movements[i]!
    return m.action === 'reach' && !m.commit ? i : null
  }

  select(i: Limb) {
    if (this.game.status === 'sent') return
    const old = this.live
    if (old !== null && i !== old) this.game.place(old, true)
    this.manual = i
    this.pending = null
    this.travel = 0
  }

  reopen(picked: Limb | null) {
    const live = this.live
    if (this.pending || this.game.drawing || (live !== null && this.manual !== null)) return null
    const i = live !== null ? this.last : (this.game.moving ?? picked ?? this.manual ?? this.last)
    if (i === null) return null
    const aim = this.game.reopen(i)
    if (aim) this.select(i)
    return aim
  }

  offerNext() {
    const game = this.game
    if (
      this.manual !== null ||
      game.moving !== null ||
      game.status !== 'climbing' ||
      game.atBelay ||
      !game.pose.limbs.every((limb) => limb.contact)
    )
      return false
    game.lift(suggest(game, this.last, true), true)
    return true
  }

  private begin() {
    if (this.game.status === 'sent' || this.game.status === 'falling') return null
    if (this.game.moving === null) this.game.lift(this.selected)
    return this.live
  }

  private aim(i: Limb, target: Contact | null) {
    const move = this.game.movements[i]!
    const last = move.target
    if (
      !target ||
      !last ||
      last === move.old ||
      move.draw ||
      i >= 2 ||
      last.point.distanceToSquared(target.point) > 0.055 ** 2
    ) {
      this.crossed.good.lip = this.crossed.medium.lip = null
    } else {
      const grade = holdQuality(i, last)
      if (grade !== 'poor' && this.game.preview(i, last) === 'good') {
        this.crossed[grade].lip = last
        this.crossed[grade].time = this.game.time
      }
    }
    this.game.aim(i, target)
  }

  private recentLip(i: Limb, target: Contact) {
    const tip = this.game.pose.limbs[i].tip
    for (const { lip, time } of [this.crossed.good, this.crossed.medium]) {
      if (!lip || this.game.time - time > 0.16) continue
      if (
        lip.point.distanceToSquared(target.point) > 0.055 ** 2 ||
        Math.abs(lip.point.z - target.point.z) > 0.03
      )
        continue
      if (Math.hypot(tip.x - lip.point.x, tip.y - lip.point.y) > 0.055) continue
      if (this.game.preview(i, lip) === 'good') return lip
    }
  }

  point(patch: Contact | null) {
    const i = this.begin()
    if (i === null) {
      if (this.manual === null || this.game.moving === null || this.game.status !== 'climbing') return false
      this.pending = { target: patch, released: false }
    } else {
      this.pending = null
      this.aim(i, patch)
    }
    return true
  }

  drive(x: number, y: number, dt: number) {
    const amount = Math.hypot(x, y)
    if (!amount) {
      this.travel = 0
      if (this.pending && this.game.moving === null) {
        const { target, released } = this.pending
        this.pending = null
        if (this.game.status !== 'climbing') this.manual = null
        else if (this.point(target) && released) this.release(true)
      }
      return
    }
    this.pending = null
    const i = this.begin()
    if (i === null) return
    const { root, end, tip } = this.game.pose.limbs[i]
    const aim = this.game.movements[i]!.target?.point ?? tip
    this.travel += dt
    const gain = this.game.drawing ? 0.69 : 0.79
    const step = (dt * (0.27 + gain * ramp(0.035, 0.23, this.travel))) / Math.max(1, amount)

    const origin = this.game.drawing ? aim : tip
    let lateral = aim.x - origin.x + x * step
    if (i >= 2 && !x) {
      const straight = ramp(0.69, 0.82, end.distanceTo(root))
      const recess = ramp(0.32, 0.55, root.z - end.z)
      lateral = (root.x - tip.x) * straight * recess * step * Math.max(0, y)
    }
    this.offset.set(lateral, aim.y - origin.y + y * step).clampLength(0, 0.075)
    const xAim = clamp(origin.x + this.offset.x, -1.78, 1.78)
    const u = i < 2 ? xAim : this.game.body.toeX(i, xAim)
    const ceiling = i < 2 ? 5.6 : Math.min(5.6, this.game.body.maxToeHeight(i, u))
    const v = clamp(origin.y + this.offset.y, -2.25, ceiling)
    this.aim(i, this.game.wall.contact(u, v, i >= 2))
  }

  grip(pointing = false) {
    const i = this.live
    if (i === null || this.game.drawing) return false
    const to = this.game.movements[i]!.target
    const tip = this.game.pose.limbs[i].tip
    if (
      !to ||
      this.game.preview(i, to) === 'out' ||
      (!pointing && Math.hypot(tip.x - to.point.x, tip.y - to.point.y) > 0.085)
    ) {
      return false
    }
    const grade = holdQuality(i, to)
    if (i < 2 && this.nearby && grade !== 'good' && to !== this.game.movements[i]!.old) {
      const allowMedium = grade === 'poor' && takesWeight(to)
      let best: Contact | undefined
      for (const lip of this.nearby(to, false)) {
        const quality = holdQuality(i, lip)
        if (quality === 'poor' || (quality === 'medium' && (!allowMedium || best))) continue
        if (this.game.preview(i, lip) !== 'good') continue
        best = lip
        if (quality === 'good') break
      }
      if (!best && grade === 'poor') {
        for (const lip of this.nearby(to, true)) {
          if (holdQuality(i, lip) !== 'good' || this.game.preview(i, lip) !== 'good') continue
          best = lip
          break
        }
        best ??= this.recentLip(i, to)
      }
      if (best) this.game.aim(i, best)
    }
    return this.commit(i)
  }

  release(pointing: boolean) {
    if (this.pending) {
      this.pending.released = true
      return true
    }
    if (this.grip(pointing)) return true
    const i = this.live
    if (i === null || this.game.drawing) return false
    if (this.game.movements[i]!.target && !this.game.supports[i].touch) {
      const touch = nearbyTouch(this.game.body, this.game.wall, i, this.game.pose.limbs[i].tip)
      if (!touch) {
        this.cancel()
        return true
      }
      this.game.aim(i, touch)
    }
    return this.commit(i)
  }

  private commit(i: Limb) {
    this.game.place(i)
    this.last = i
    this.manual = null
    this.travel = 0
    return true
  }

  cancel(undo = false) {
    if (undo && this.manual === null && this.live === null) this.game.undo()
    else this.game.cancelInput(undo)
    this.manual = null
    this.pending = null
    this.travel = 0
  }

  reset() {
    this.cancel()
    this.last = null
  }
}
