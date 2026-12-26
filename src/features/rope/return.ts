import type { Vector3 } from 'three'
import type { RockHeight } from '../../core/rig'
import { RopeSkin, type RopePoint } from './belay/rope'
import { finishPitons } from './belay/station'

export class ReturnStrand extends RopeSkin {
  readonly points: RopePoint[] = []

  constructor(
    height: RockHeight,
    private station: Vector3,
    private readonly pitons: readonly Vector3[] = finishPitons(height),
  ) {
    super(height)
    this.name = 'Partner strand'
  }

  draw(tie: Vector3, line: readonly Vector3[], clips: readonly Vector3[]) {
    let s = 0
    for (let i = 0; i < line.length; i++) {
      const p = line[i]
      const clip =
        clips.find((q) => q.distanceToSquared(p) < 0.000004) ??
        this.pitons.find((q) => q.distanceToSquared(p) < 0.000004)
      const position = !i ? tie : i === line.length - 1 ? this.station : (clip ?? p)
      if (i) s += this.points[i - 1].position.distanceTo(position)
      const point = (this.points[i] ??= { position, s })
      point.position = position
      point.s = s
      point.knot = clip
    }
    this.points.length = line.length
    this.update(this)
  }
}
