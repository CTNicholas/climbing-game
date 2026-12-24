import { Vector3 } from 'three'
import { ramp } from '../../core/math'
import { heelRise, heelSpan, side, type Limb, type RockHeight } from '../../core/rig'
import type { Contact } from '../rock'
import { reach, type Anatomy } from './anatomy'
import type { Climb } from './climb'
import { holdQuality } from './support'

const { abs, cos, exp, max, min, sin, sqrt } = Math
const patience = 0.6
const straightLeg = 0.74
const extended = 0.8
const highest = 0.3
const pointed = 0.8
const wrist = new Vector3()

export class Rise {
  foot: Limb | null = null
  hold: Contact | null = null
  lean = 0
  private stage: 'ready' | 'loading' | 'driving' | 'trailing' | 'settling' = 'ready'
  private hand: 0 | 1 = 0
  private attempt: object | null = null
  private origins: (Contact | null | undefined)[] = []
  private returnable = false
  private trying = 0
  private age = 0
  private peel = 0
  private speed = 0
  private start = 0
  private height = -Infinity
  private heel = 0
  private fold = 0
  private ease = 0
  private slowing = 1
  private readonly from = new Vector3()

  reset(body: Anatomy) {
    this.foot = this.hold = this.attempt = null
    this.height = -Infinity
    this.stage = 'ready'
    this.origins = []
    this.returnable = false
    this.lean = this.trying = this.age = this.peel = this.speed = this.heel = this.ease = 0
    body.heelLift.fill(0)
  }

  get trailing() {
    return this.stage === 'driving' || this.stage === 'trailing' ? this.foot : null
  }

  private get pushing() {
    return this.stage === 'loading' || this.stage === 'driving'
  }

  helps(i: Limb) {
    return this.pushing && i === this.hand && this.age < 1.6
  }

  private short(game: Climb, i: 0 | 1) {
    const move = game.movements[i]
    if (move?.action !== 'reach' || !move.target || (!move.eager && !move.commit)) return -Infinity
    const { root } = game.pose.limbs[i]
    const { point } = move.target
    if (point.y - root.y < 1.1 * abs(point.x - root.x)) return -Infinity
    return game.body.joint(i, point, wrist).distanceTo(root) - reach[i]
  }

  private lowFoot(game: Climb, i: 0 | 1): Limb | null {
    const { movements, pose, supports, swing } = game
    const move = movements[i]
    if (!move || move.commit || move.hovering || move.draw || game.relaxing || game.charging) return null
    if (pose.panic > 0.02 || game.lean.y < -0.1 || game.velocity.lengthSq() > 0.04) return null
    if (swing[i].lengthSq() > 0.12) return null
    const grip = supports[1 - i].patch
    if (!grip || grip.grip === 'smear' || pose.limbs[1 - i].fatigue > 0.8) return null

    const [, , left, right] = pose.limbs
    const step = right.tip.y - left.tip.y
    if (left.contact && right.contact && abs(step) < 0.26) return null
    const high: Limb = left.contact && (!right.contact || step < 0) ? 2 : 3
    const low: Limb = high === 2 ? 3 : 2
    const leg = pose.limbs[high]
    const { patch } = supports[high]
    if (!patch || patch.grip === 'smear' || holdQuality(high, patch) === 'poor') return null
    if (movements[low] || leg.fatigue > 0.8 || leg.root.distanceTo(leg.end) > 0.7) return null
    const short = this.short(game, i)
    return short > 0.012 && short < 0.4 ? low : null
  }

  private wait(game: Climb, dt: number) {
    const i = game.movements[0] ? 0 : 1
    const move = game.movements[i]
    if (move !== this.attempt) this.trying = 0
    this.attempt = move
    const foot = this.lowFoot(game, i)
    if (foot === null) this.trying = min(this.trying, max(0, this.trying - 4 * dt))
    else if ((this.trying += dt) >= patience) this.begin(game, i, foot)
  }

  private begin(game: Climb, i: 0 | 1, foot: Limb) {
    const { touch } = game.supports[foot]
    const move = game.movements[i]!
    this.hand = i
    this.origins = [move.old, move.replacing]
    this.returnable = !!touch
    if (touch || foot !== this.foot) this.hold = touch
    this.foot = foot
    this.stage = touch ? 'loading' : 'driving'
    this.age = this.peel = this.speed = this.trying = 0
    this.fold = Infinity
    this.start = this.height = game.pose.pelvis.y
    this.heel = touch ? heelRoom(game.wall.height, touch.point) : 0
  }

  private push(game: Climb, dt: number, high: Limb) {
    const { pelvis, limbs } = game.pose
    const { root, end } = limbs[high]
    this.age += dt
    const short = this.short(game, this.hand)
    const length = root.distanceTo(end)
    this.fold = min(this.fold, length)
    const standing = short > -0.12 ? ramp(0.065, 0.035, length - this.fold) : 0
    const want = max(ramp(-0.012, 0.05, short), standing) * ramp(0, 0.34, this.age)
    const span = extended ** 2 - (root.x - end.x) ** 2 - (root.z - end.z) ** 2
    const top = end.y + sqrt(max(0, span)) - root.y + pelvis.y
    this.speed += (0.5 * want - this.speed) * (1 - exp(-dt * 10))
    this.height = min(this.height + this.speed * dt, top, this.start + highest, pelvis.y + 0.09)
    if (short < -0.12 && short > -Infinity) this.height = max(this.height - 0.16 * dt, pelvis.y - 0.1)
    return short
  }

  private coast({ pose, velocity }: Climb, seconds: number) {
    this.from.copy(pose.pelvis).addScaledVector(velocity, 0.18)
    this.ease = 1
    this.slowing = seconds
  }

  update(game: Climb, dt: number): 'lift' | 'return' | undefined {
    const { body, movements, pose, supports } = game
    if (this.stage === 'ready' || this.stage === 'trailing') this.wait(game, dt)
    const foot = this.foot
    if (foot === null) return
    const high: Limb = foot === 2 ? 3 : 2
    const low = supports[foot]
    const move = movements[this.hand]
    let action: 'lift' | 'return' | undefined
    let undone = (move?.action === 'return' || move?.action === 'undo') && this.origins.includes(move.target)

    if (this.pushing) {
      const slipping = pose.panic > 0.12
      const reaching = move?.action === 'reach' && !move.draw && !move.bracing
      const short = reaching ? this.push(game, dt, high) : -Infinity
      if (!reaching || slipping || game.charging || !supports[high].patch) {
        this.stage = low.touch ? 'settling' : 'trailing'
        if (slipping) {
          undone = true
          this.trying = -3
        }
      } else if (this.stage === 'loading') {
        const { root, end } = pose.limbs[foot]
        if (short < -0.08) this.stage = 'settling'
        else if (this.peel || root.distanceTo(end) > straightLeg) this.peel = min(1, this.peel + dt / 0.36)
        if (this.peel > 0.86 && !supports[high].overload) {
          this.stage = 'driving'
          this.peel = 0
          this.coast(game, 0.6)
          action = 'lift'
        }
      }
    } else {
      this.height -= 0.42 * dt
      if (this.height < pose.pelvis.y - 0.12) this.height = -Infinity
    }

    if (this.stage === 'settling') {
      this.peel = max(0, this.peel - dt / 0.28)
      if (!this.peel) {
        this.stage = 'ready'
        low.share = 1
      }
    } else if (this.stage === 'trailing' && low.touch) {
      this.stage = 'ready'
      this.hold = null
    } else if (this.stage === 'trailing' && this.returnable && undone && !movements[foot]) {
      this.returnable = false
      this.height = -Infinity
      this.coast(game, 0.95)
      action = 'return'
    }

    const weighting = this.stage === 'loading' || this.stage === 'settling'
    if (weighting) low.share = 1 - ramp(0.05, 0.84, this.peel)
    this.ease = max(0, this.ease - dt / this.slowing)
    this.lean += (Number(this.pushing) - this.lean) * (1 - exp(-dt * (this.pushing ? 4.2 : 3.4)))

    const heel = body.heelLift[foot - 2]
    const relaxed = this.trailing !== null && !movements[foot] ? 0.34 : 0
    body.heelLift[foot - 2] = weighting
      ? this.heel * ramp(0, 0.86, this.peel)
      : heel + (relaxed - heel) * (1 - exp(-dt * 7))
    if (this.stage === 'ready' && this.lean < 0.002 && body.heelLift[foot - 2] < 0.002) {
      this.lean = body.heelLift[foot - 2] = 0
      this.foot = null
    }
    return action
  }

  shape(goal: Vector3) {
    goal.y = max(goal.y, this.height)
    const held = this.ease ** 2
    goal.x += (this.from.x - goal.x) * held
    goal.y += (this.from.y - goal.y) * held
  }

  trail(i: Limb, root: Vector3, out: Vector3) {
    return out.copy(root).add(wrist.set(side(i) * 0.2, -0.65, 0.07))
  }

  clearance(gap: number) {
    return gap - 0.024 * this.lean
  }
}

function heelRoom(h: RockHeight, { x, y, z }: Vector3) {
  for (let angle = pointed; angle > 0.05; angle -= 0.1) {
    const rise = heelRise * cos(angle) + heelSpan * sin(angle)
    const span = heelSpan * cos(angle) - heelRise * sin(angle)
    if (z + span > h(x, y + rise) + 0.045 && z + 0.5 * span > h(x, y + 0.5 * rise) + 0.03) return angle
  }
  return 0
}
