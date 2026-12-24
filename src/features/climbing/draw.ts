import { Vector3 } from 'three'
import { mix, ramp } from '../../core/math'
import { side, type Chain, type Pose, type RockHeight } from '../../core/rig'
import type { Contact } from '../rock'
import type { Climb } from './climb'
import { followAim } from './steering'
import { holdQuality, takesWeight } from './support'
import { canTouch } from './touch'

type Hand = 0 | 1
type Pass = { to: Hand; hold: Contact; returnTo: Contact; aim: Contact; elapsed: number; duration: number }

function meetingHold(game: Climb, from: Hand, to: Hand) {
  const { pose, supports } = game
  const support = supports[to]
  const hold = support.patch
  if (
    game.status !== 'climbing' ||
    pose.falling ||
    !pose.limbs[to].contact ||
    !hold ||
    hold.grip === 'smear' ||
    holdQuality(to, hold) === 'poor' ||
    support.slipping ||
    pose.limbs[from].fatigue >= 1 ||
    (!(pose.limbs[2].contact && supports[2].patch) && !(pose.limbs[3].contact && supports[3].patch)) ||
    !canTouch(game.body, from, hold.point)
  )
    return null
  return hold
}

function matchingHold(game: Climb, hand: Hand, hold: Contact) {
  let best: Contact | null = null
  for (const span of [0.14, 0.17, 0.11, 0.2]) {
    const x = hold.point.x + side(hand) * span
    if (Math.abs(x) > 1.78) continue
    for (let row = 0; row < 4; row++) {
      const candidate = game.wall.contact(x, hold.point.y - row * 0.025, false)
      if (!takesWeight(candidate) || !canTouch(game.body, hand, candidate.point)) continue
      if (holdQuality(hand, candidate) === 'good') return candidate
      if (!best || candidate.purchase > best.purchase) best = candidate
    }
  }
  return best
}

export function seatCam(
  arm: Chain,
  from: Vector3,
  at: Contact,
  time: number,
  dt: number,
  height: RockHeight,
) {
  const align = ramp(0, 0.14, time)
  const press = ramp(0.04, 0.205, time)
  const tip = arm.tip.lerpVectors(from, at.point, align)
  tip.y -= 0.04 * align
  tip.z = Math.max(
    height(tip.x, tip.y) + 0.018,
    mix(from.z, at.point.z + 0.038, press) + 0.036 * align * (1 - align),
  )
  tip.z += 0.018 * ramp(0.235, 0.29, time)
  arm.normal.lerp(at.normal, 1 - Math.exp(-dt * 20)).normalize()
}

export class Draw {
  private readonly from: Vector3
  private readonly goal = new Vector3()
  private readonly belt = new Vector3()
  private readonly velocity = new Vector3()
  private transfer?: Pass
  atBelt = 0

  constructor(
    private carrier: Hand,
    readonly slot: number,
    private hook: Vector3,
    pose: Pose,
    private readonly home: Contact | null,
  ) {
    this.from = pose.limbs[carrier].tip.clone()
  }

  get hand() {
    return this.carrier
  }

  get passing() {
    return !!this.transfer
  }

  get ready() {
    const pass = this.transfer
    return !!pass && pass.to !== this.hand && pass.duration > 0 && pass.elapsed >= pass.duration
  }

  pass(game: Climb, to: Hand) {
    if (this.passing || to === this.hand) return false
    const hold = meetingHold(game, this.hand, to)
    if (!hold) return false
    const returnTo =
      this.home && takesWeight(this.home) && canTouch(game.body, to, this.home.point)
        ? this.home
        : matchingHold(game, to, hold)
    if (!returnTo) return false
    const aim = game.wall.contact(hold.point.x + side(to) * 0.19, hold.point.y - 0.075, false)
    this.transfer = { to, hold, returnTo, aim, elapsed: 0, duration: 0 }
    return true
  }

  cancelPass() {
    this.transfer = undefined
  }

  exchange(game: Climb) {
    const pass = this.transfer!
    const arm = game.pose.limbs[this.hand]
    if (
      arm.cam !== this.slot ||
      arm.tip.distanceToSquared(pass.hold.point) > 0.025 ** 2 ||
      meetingHold(game, this.hand, pass.to) !== pass.hold
    )
      return this.cancelPass()
    if (!canTouch(game.body, pass.to, pass.returnTo.point)) {
      const match = matchingHold(game, pass.to, pass.hold)
      if (!match) return this.cancelPass()
      pass.returnTo = match
    }
    this.carrier = pass.to
    pass.elapsed = 0
    return pass
  }

  follow(p: Pose, time: number, dt: number, aim: Contact | null, height: RockHeight) {
    const { hand, belt, goal, transfer } = this
    const arm = p.limbs[hand]
    const down = ramp(0.025, 0.44, time)
    const up = ramp(0.51, 0.94, time)
    this.atBelt = down * (1 - up)
    let clearance = 0.045
    if (transfer && up === 1) {
      transfer.elapsed += dt
      if (transfer.to !== hand) {
        const { tip, normal } = arm
        const { hold } = transfer
        if (!transfer.duration) {
          this.from.copy(tip)
          this.velocity.setScalar(0)
          transfer.duration = Math.max(0.27, tip.distanceTo(hold.point) * 0.72)
        }
        const t = ramp(0, transfer.duration, transfer.elapsed)
        const arc = 4 * t * (1 - t)
        tip.lerpVectors(this.from, hold.point, t)
        tip.x += side(hand) * 0.035 * arc
        tip.z = Math.max(height(tip.x, tip.y) + 0.04 * arc, tip.z + 0.075 * arc)
        normal.lerp(hold.normal, 1 - Math.exp(-dt * 18)).normalize()
        return false
      }
      clearance *= ramp(0, 0.09, transfer.elapsed)
      if (transfer.elapsed < 0.16) aim = transfer.aim
      else this.transfer = undefined
    }
    belt.copy(this.hook).applyQuaternion(p.pelvisQ).add(p.pelvis)
    belt.y -= 0.052
    belt.z += 0.032
    if (aim) {
      goal.copy(aim.point)
      goal.y -= 0.035
      goal.z += 0.104
      arm.normal.lerp(aim.normal, 1 - Math.exp(-dt * 15)).normalize()
    } else goal.set(arm.root.x + side(hand) * 0.25, arm.root.y + 0.14, arm.root.z - 0.18)
    goal.sub(arm.root).clampLength(0, 0.64).add(arm.root)
    goal.lerp(belt, 1 - up).lerp(this.from, 1 - down)
    const arc = 4 * (down * (1 - down) + up * (1 - up))
    goal.x += side(hand) * arc * 0.205
    goal.z = Math.max(height(goal.x, goal.y) + 0.045 * down, goal.z + arc * 0.074)
    if (up < 1) arm.tip.lerp(goal, 1 - Math.exp(-dt * 54))
    else {
      followAim(hand, this.velocity, goal.sub(arm.tip), dt)
      arm.tip.addScaledVector(this.velocity, dt)
      arm.tip.z = Math.max(arm.tip.z, height(arm.tip.x, arm.tip.y) + clearance)
    }
    arm.hang = 0
    if (down < 1 || arm.cam !== null) return false
    arm.cam = this.slot
    return true
  }
}
