import { Vector2 } from 'three'
import type { Climb } from './climb'
import { clamp, ramp } from './core/math'
import { type Contact } from './features/rock'
import { limbs, side, type Limb } from './core/rig'

// A trailing foot, a low or crossed hand, and a lightly loaded support are
// good candidates. A loose limb takes precedence, hands first on the rope.
export function suggest(game: Climb, last: Limb | null) {
  let best = -Infinity,
    pick: Limb = 0
  for (const i of limbs) {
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

/** One physical reach shared by pointer, keyboard and stick. Selection alone
 * never peels a loaded extremity off the rock. */
export class Steering {
  manual: Limb | null = null
  private last: Limb | null = null
  private travel = 0
  private offset = new Vector2()
  private pending: Contact | null = null
  constructor(private game: Climb) {}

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

  private begin() {
    if (this.game.status === 'sent' || this.game.status === 'falling') return null
    if (this.game.moving === null) this.game.lift(this.selected)
    return this.live
  }

  point(patch: Contact | null) {
    const i = this.begin()
    // When switching limbs, the old one must finish returning before the
    // new one comes off. Remember the latest pointer position, never a click.
    this.pending = i === null && this.manual !== null && this.game.moving !== null ? patch : null
    if (i !== null) this.game.aim(i, patch)
  }

  drive(x: number, y: number, dt: number) {
    const amount = Math.hypot(x, y)
    if (!amount) {
      this.travel = 0
      if (this.pending && this.game.moving === null) this.point(this.pending)
      return
    }
    this.pending = null
    const i = this.begin()
    if (i === null) return
    const tip = this.game.pose.limbs[i].tip
    const aim = this.game.movements[i]!.target?.point ?? tip
    this.travel += dt
    const step = (dt * (0.27 + 0.69 * ramp(0.035, 0.23, this.travel))) / Math.max(1, amount)
    // Limit the lead over the real tip. Holding a direction at full extension
    // must not store up metres of travel to unwind when reversing.
    this.offset.set(aim.x - tip.x + x * step, aim.y - tip.y + y * step).clampLength(0, 0.075)
    this.game.aim(
      i,
      this.game.wall.contact(
        clamp(tip.x + this.offset.x, -1.78, 1.78),
        clamp(tip.y + this.offset.y, -2.25, 5.6),
        i >= 2,
      ),
    )
  }

  grip() {
    const i = this.live
    if (i === null) return false
    const to = this.game.movements[i]!.target
    const tip = this.game.pose.limbs[i].tip
    if (
      !to ||
      this.game.preview(i, to) === 'out' ||
      Math.hypot(tip.x - to.point.x, tip.y - to.point.y) > 0.085
    ) {
      // A flick faster than the body can move is still a reach, not a
      // queued flight to a distant click. Keep steering until the next grip.
      return false
    }
    this.game.place(i)
    this.last = i
    this.manual = null
    this.travel = 0
    return true
  }

  cancel(undo = false) {
    if (undo && this.manual === null && this.live === null) this.game.undo()
    else this.game.cancelInput()
    this.manual = null
    this.pending = null
    this.travel = 0
  }

  reset() {
    this.cancel()
    this.last = null
  }
}
