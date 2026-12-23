import { Vector2, Vector3 } from 'three'
import { heelRise, heelSpan, type Chain, type Limb, type RockHeight } from '../../core/rig'
import type { Climb } from './climb'
import { holdQuality } from './support'

const directions = Array.from({ length: 8 }, (_, j) => {
  const angle = (j * Math.PI) / 4
  return new Vector2(Math.cos(angle), Math.sin(angle))
})

export class Edging {
  private foot: Limb | null = null
  private readonly sample = new Vector3()
  private readonly hip = new Vector3()
  private readonly aim = new Vector2()
  private readonly lean = new Vector2()

  private scan(game: Climb, i: Limb, at: Vector3) {
    this.sample.copy(at)
    this.hip.copy(game.pose.limbs[i].root)
    this.aim.setScalar(0)
    for (const radius of [0.022, 0.04]) {
      for (const dir of directions) {
        const lip = game.wall.contact(at.x + radius * dir.x, at.y + radius * dir.y, true)
        if (holdQuality(i, lip) !== 'good' || Math.abs(lip.point.z - at.z) > 0.035) continue
        if (game.preview(i, lip) === 'good') this.aim.add(dir)
      }
      if (this.aim.lengthSq() > 0.25) {
        this.aim.setLength(radius < 0.03 ? 0.095 : 0.073)
        return
      }
      this.aim.setScalar(0)
    }
  }

  update(game: Climb, dt: number) {
    const i = game.moving
    if (i !== this.foot) {
      this.foot = i
      this.lean.setScalar(0)
      this.sample.z = Infinity
    }
    if (i === null || i < 2) return
    const move = game.movements[i]!
    const target = move.target
    const { tip, root, contact } = game.pose.limbs[i]
    if (
      !contact &&
      !move.commit &&
      target &&
      holdQuality(i, target) !== 'good' &&
      Math.hypot(tip.x - target.point.x, tip.y - target.point.y) < 0.012 &&
      Math.abs(tip.z - target.point.z) < 0.046
    ) {
      if (
        this.sample.distanceToSquared(target.point) > 0.006 ** 2 ||
        this.hip.distanceToSquared(root) > 0.01 ** 2
      )
        this.scan(game, i, target.point)
    } else {
      this.aim.setScalar(0)
      this.sample.z = Infinity
    }
    this.lean.lerp(this.aim, 1 - Math.exp(-dt * (move.commit ? 34 : 14)))
  }

  tilt(i: Limb, { tip, end, root }: Chain, h: RockHeight) {
    if (this.foot !== i || this.lean.lengthSq() < 1e-7) return
    const yaw = Math.atan2(end.x - tip.x, end.z - tip.z) - this.lean.x
    const c = Math.cos(this.lean.y),
      s = Math.sin(this.lean.y)
    const rise = heelRise * c - heelSpan * s
    const span = heelSpan * c + heelRise * s
    const x = span * Math.sin(yaw),
      z = span * Math.cos(yaw)
    const length = Math.hypot(tip.x + x - root.x, tip.y + rise - root.y, tip.z + z - root.z)
    if (length < 0.31 || length > 0.84) return
    if (tip.z + z < h(tip.x + x, tip.y + rise) + 0.04) return
    if (tip.z + 0.5 * z < h(tip.x + 0.5 * x, tip.y + 0.5 * rise) + 0.026) return
    end.set(tip.x + x, tip.y + rise, tip.z + z)
  }
}
