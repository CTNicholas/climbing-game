import { Vector3 } from 'three'
import { ramp } from '../../core/math'
import { side, type Pose, type RockHeight } from '../../core/rig'
import type { Contact } from '../rock'
import { followAim } from './steering'

export class Draw {
  private readonly from: Vector3
  private readonly goal = new Vector3()
  private readonly belt = new Vector3()
  private readonly velocity = new Vector3()
  atBelt = 0

  constructor(
    readonly hand: 0 | 1,
    readonly slot: number,
    private hook: Vector3,
    pose: Pose,
  ) {
    this.from = pose.limbs[hand].tip.clone()
  }

  follow(p: Pose, time: number, dt: number, aim: Contact | null, height: RockHeight) {
    const { hand, belt, goal } = this
    const arm = p.limbs[hand]
    const down = ramp(0.025, 0.44, time)
    const up = ramp(0.51, 0.94, time)
    this.atBelt = down * (1 - up)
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
      arm.tip.z = Math.max(arm.tip.z, height(arm.tip.x, arm.tip.y) + 0.045)
    }
    arm.hang = 0
    if (down < 1 || arm.cam !== null) return false
    arm.cam = this.slot
    return true
  }
}
