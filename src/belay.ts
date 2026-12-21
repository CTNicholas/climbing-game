import { Group, Vector3 } from 'three'
import type { RockHeight } from './core/rig'
import { Attachment, Strand } from './belay/strand'
import { RopeSkin } from './belay/rope'
import { station } from './belay/station'

const SLACK = 0.6
const CLIMBER_MASS = 74

/** Second on a single pitch. The master stays fixed while rope runs through it. */
export class Belay {
  readonly group = new Group()
  tension = 0
  private readonly climber = new Attachment(0, CLIMBER_MASS)
  private readonly brake = new Attachment(0)
  private readonly strand: Strand
  private readonly skin: RopeSkin

  constructor(height: RockHeight, anchor: Vector3) {
    this.brake.at(anchor)
    this.strand = new Strand(height, [this.climber, this.brake])
    this.skin = new RopeSkin(height)
    this.group.name = 'Belay'
    this.group.add(station(height, anchor), this.skin)
  }

  reset(tie: Vector3): void {
    this.climber.at(tie)
    this.brake.s = tie.distanceTo(this.brake.position) + SLACK
    this.strand.reset()
    this.tension = 0
    this.draw()
  }

  step(dt: number, tie: Vector3, velocity: Vector3, takeIn: boolean): Vector3 {
    if (!this.strand.points.length) this.reset(tie)
    this.climber.at(tie, velocity)
    if (takeIn && dt > 0) {
      const target = tie.distanceTo(this.brake.position) + SLACK
      // Feed in both directions during controlled movement. A first tentative
      // re-grip should not dump another armful of slack into a loaded system.
      const payout = this.tension > 150 ? 0.18 : 2
      this.brake.s += Math.max(-2 * dt, Math.min(payout * dt, target - this.brake.s))
    }
    this.strand.step(dt)
    this.tension = this.climber.force.length()
    // The caller integrates gravity and this reaction, once each. Never return
    // a mutable solver scratch vector or alter the caller's pose.
    return this.climber.force.clone()
  }

  draw(): void {
    this.skin.update(this.strand)
  }
}
