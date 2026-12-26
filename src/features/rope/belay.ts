import { Group, Vector3 } from 'three'
import type { RockHeight } from '../../core/rig'
import { clamp, ramp } from '../../core/math'
import { Attachment, Strand } from './belay/strand'
import { RopeSkin } from './belay/rope'
import { finishPitons, lowerStation, station } from './belay/station'

const SLACK = 0.6
const CLIPPED_SLACK = 0.145
const CLIMBER_MASS = 74

export class Belay {
  readonly group = new Group()
  readonly pitons: readonly Vector3[]
  tension = 0
  ownLoad = 0
  partnerLoad = 0
  private transferred = 0
  private seating = 0
  private readonly climber = new Attachment(0, CLIMBER_MASS)
  private readonly brake = new Attachment(0)
  private readonly knots = [this.climber, this.brake]
  private readonly pull = new Vector3()
  private readonly strand: Strand
  private readonly skin: RopeSkin

  constructor(height: RockHeight, anchor = lowerStation(height)) {
    this.pitons = finishPitons(height)
    this.brake.at(anchor)
    this.strand = new Strand(height, this.knots)
    this.skin = new RopeSkin(height)
    this.group.name = 'Belay'
    this.group.add(station(height, anchor, this.pitons), this.skin)
  }

  get clipped() {
    return this.knots.length > 2
  }

  reset(tie: Vector3): void {
    this.transferred = this.partnerLoad = 0
    this.route([], tie)
  }

  clip(point: Vector3, tie: Vector3) {
    const guides = this.knots.slice(1, -1).map((k) => k.position)
    this.route([...guides, point], tie)
  }

  route(clips: readonly Vector3[], tie: Vector3) {
    this.climber.at(tie)
    this.knots.length = 0
    if (clips.length) {
      this.brake.s = 0
      this.knots.push(this.brake)
      let guide = this.brake
      for (const clip of clips) {
        guide = new Attachment(guide.s + guide.position.distanceTo(clip) + 0.018).at(clip)
        this.knots.push(guide)
      }
      this.climber.s = guide.s + guide.position.distanceTo(tie) + CLIPPED_SLACK
      this.knots.push(this.climber)
    } else {
      this.climber.s = 0
      this.brake.s = tie.distanceTo(this.brake.position) + SLACK
      this.knots.push(this.climber, this.brake)
    }
    this.strand.reset()
    this.seating = this.ownLoad = this.tension = 0
    this.draw()
  }

  step(dt: number, tie: Vector3, velocity: Vector3, takeIn: boolean, resting = false): Vector3 {
    if (!this.strand.points.length) this.reset(tie)
    this.climber.at(tie, velocity)
    const clipped = this.clipped
    const guide = clipped ? this.knots[this.knots.length - 2] : this.brake
    const transfer = clamp(this.partnerLoad * 0.28, 0, 218)
    this.transferred = transfer
      ? this.transferred + (transfer - this.transferred) * (1 - Math.exp(-dt * 13))
      : 0
    if (takeIn && dt > 0) {
      const span = tie.distanceTo(guide.position)
      const slack = (clipped ? CLIPPED_SLACK : SLACK) * (1 - this.transferred / 340)
      const feed = clipped ? this.climber : this.brake
      const seat = clipped && resting
      this.seating = seat ? this.seating + dt : 0
      const preload = 1.004 - 0.059 * ramp(0.26, 1.05, this.seating)
      const target = (clipped ? guide.s : 0) + (seat ? Math.max(0.06, span * preload) : span + slack)
      const payout = this.ownLoad > 150 && !seat ? 0.18 : 2
      feed.s += clamp(target - feed.s, (seat ? -0.69 : -2) * dt, payout * dt)
    }
    this.strand.step(dt)
    this.ownLoad = this.climber.force.length()
    const force = this.climber.force.clone()
    if (this.transferred > 0)
      force.addScaledVector(this.pull.subVectors(guide.position, tie).normalize(), this.transferred)
    this.tension = force.length()
    return force
  }

  line() {
    const points = this.strand.points
    const stride = Math.max(1, Math.ceil(points.length / 84))
    const line: Vector3[] = []
    for (let i = 0; i < points.length; i++) {
      const point = points[i]
      if (point.knot || i % stride === 0) line.push(point.knot?.position ?? point.position)
    }
    return this.knots[0] === this.climber ? line : line.reverse()
  }

  draw(tie?: Vector3): void {
    if (tie) this.climber.position.copy(tie)
    const end = this.knots[0] === this.climber ? 0 : this.strand.points.length - 1
    this.strand.points[end]?.position.copy(this.climber.position)
    this.skin.update(this.strand)
  }
}
