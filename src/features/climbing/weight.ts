import { Vector3 } from 'three'
import { clamp, mix, ramp } from '../../core/math'
import { side, type Limb } from '../../core/rig'
import { reach } from './anatomy'
import type { Climb } from './climb'
import { takesWeight } from './support'

const aim = new Vector3()

function correction(game: Climb, i: Limb, goal: Vector3) {
  const move = game.movements[i]
  if (
    move?.action !== 'reach' ||
    !move.target ||
    move.target === move.old ||
    !takesWeight(move.target) ||
    move.hovering ||
    move.matching ||
    move.draw
  )
    return 0
  const { point } = move.target
  const { limbs, pelvis } = game.pose
  const { root } = limbs[i]
  if (i >= 2) {
    if (game.body.toeX(i, point.x) !== point.x || point.y > game.body.maxToeHeight(i, point.x, goal) + 0.04)
      return 0
  } else if (
    side(i) * (point.x - pelvis.x) < -0.14 ||
    (point.y - root.y > 1.1 * Math.abs(point.x - root.x) && Math.abs(limbs[2].tip.y - limbs[3].tip.y) >= 0.26)
  ) {
    return 0
  }
  game.body.joint(i, point, aim).sub(root).add(pelvis).sub(goal)
  const distance = aim.length()
  const short = distance - reach[i]
  if (short < -0.012 || short > 0.37) return 0
  const dz = clamp(aim.z * ((short + 0.012) / distance), -0.082, 0.035)
  const radius = Math.sqrt(Math.max(0, (reach[i] - 0.012) ** 2 - (aim.z - dz) ** 2))
  const fraction = clamp(1 - radius / Math.max(0.001, Math.hypot(aim.x, aim.y)))
  const low = i >= 2 ? ramp(-0.7, -0.88, aim.y) * ramp(0.005, 0.08, short) : 0
  aim.set(
    clamp(aim.x * mix(fraction, 1, low), -0.239, 0.239),
    clamp(mix(aim.y * fraction, -0.25, low), -0.25, 0.25),
    dz,
  )
  return ramp(0.12, 0.34, move.age) * ramp(0.37, 0.24, short)
}

export function shiftWeight(game: Climb, goal: Vector3, offset: Vector3, dt: number) {
  const i = game.moving
  const amount = i === null || game.lean.lengthSq() || game.charging ? 0 : correction(game, i, goal)
  if (!amount && offset.lengthSq() < 1e-8) {
    offset.setScalar(0)
    return
  }
  if (i === null || !game.movements[i]?.bracing)
    offset.lerp(aim.multiplyScalar(amount), 1 - Math.exp(-dt * 9))
  goal.add(offset)
  game.body.project(goal, game.supports)
}
