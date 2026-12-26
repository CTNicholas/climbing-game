import { Vector2, type Vector3 } from 'three'
import type { Climb } from './climb'
import { clamp, mix, ramp } from '../../core/math'
import { type Contact } from '../rock'
import { limbs, side, type Limb } from '../../core/rig'
import { shoeSpeed } from './anatomy'
import { matchFoot, occupiedToe } from './footwork'
import { holdQuality } from './support'
import { nearbyTouch } from './touch'

type GripSearch = (
  target: Contact,
  foot: boolean,
  better: (patch: Contact) => 'medium' | 'good' | undefined,
  crossed?: Contact,
) => Contact | undefined

function sameSpot(hold: Contact | null | undefined, patch: Contact) {
  return hold && hold.point.distanceToSquared(patch.point) <= 0.013 ** 2
}

export const hurry = (moving: number) => ramp(0.4, 1, moving)

export function followAim(i: Limb, velocity: Vector3, offset: Vector3, dt: number, moving = 0) {
  const k = hurry(moving)
  const top = i < 2 ? mix(2.38, 2.6, k) : mix(shoeSpeed, 2.3, k)
  const desired = offset.multiplyScalar(32).clampLength(0, top)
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
    const through = i === game.body.stride.trailing ? 0.24 : 0
    const score = behind + crossed * 0.46 + through + 0.18 * c.fatigue - cost - (i === last ? 0.19 : 0)
    if (score > best) {
      best = score
      pick = i
    }
  }
  return pick
}

export class Steering {
  private choice: Limb | null = null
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
    private readonly nearby?: GripSearch,
  ) {}

  get manual() {
    return this.game.drawing?.hand ?? this.choice
  }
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
    if (!this.game.canSteer) return
    const old = this.live
    if (old !== null && i !== old) this.game.place(old, true)
    this.choice = i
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
      game.summit ||
      !limbs.every((i) => game.pose.limbs[i].contact || i === game.trailing)
    )
      return false
    game.lift(game.trailing ?? suggest(game, this.last, true), true)
    return true
  }

  private begin() {
    if (!this.game.canSteer) return null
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

  canAim(i: Limb, patch: Contact | null) {
    return this.game.preview(i, patch) !== 'out' || !!(patch && occupiedToe(this.game, i, patch))
  }

  point(patch: Contact | null) {
    const i = this.begin()
    if (i === null) {
      if (this.manual === null || this.game.moving === null || this.game.status !== 'climbing') return false
      this.pending = { target: patch, released: false }
    } else {
      this.pending = null
      this.travel = 0
      this.aim(i, patch)
    }
    return true
  }

  drive(x: number, y: number, dt: number) {
    const amount = Math.hypot(x, y)
    if (!amount) {
      if (this.travel) this.game.ease()
      this.travel = 0
      if (this.pending && this.game.moving === null) {
        const { target, released } = this.pending
        this.pending = null
        if (this.game.status !== 'climbing') this.choice = null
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
    const base = this.game.drawing ? 0.27 : 0.34
    const extra = this.game.drawing ? 0 : 0.17 * hurry(this.travel)
    const step = (dt * (base + gain * ramp(0.035, 0.23, this.travel) + extra)) / Math.max(1, amount)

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
    const { target: to, old, replacing, hovering } = this.game.movements[i]!
    const tip = this.game.pose.limbs[i].tip
    if (to && !sameSpot(old, to) && matchFoot(this.game, i, to)) return this.commit(i)
    if (
      !to ||
      this.game.preview(i, to) === 'out' ||
      (!pointing && Math.hypot(tip.x - to.point.x, tip.y - to.point.y) > 0.085)
    ) {
      return false
    }
    const grade = holdQuality(i, to)
    if (this.nearby && grade !== 'good' && !hovering && !sameSpot(old, to) && !sameSpot(replacing, to)) {
      const better = (lip: Contact) => {
        const quality = holdQuality(i, lip)
        if (quality === 'poor' || quality === grade || sameSpot(old, lip) || sameSpot(replacing, lip)) return
        if (this.game.preview(i, lip) === 'good') return quality
      }
      const crossed = i < 2 && grade === 'poor' ? this.recentLip(i, to) : undefined
      const best = this.nearby(to, i >= 2, better, crossed)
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
    this.choice = null
    this.travel = 0
    return true
  }

  cancel(undo = false) {
    if (undo && this.manual === null && this.live === null) this.game.undo()
    else this.game.cancelInput(undo)
    this.choice = null
    this.pending = null
    this.travel = 0
  }

  reset() {
    this.cancel()
    this.last = null
  }
}
