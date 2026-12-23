import { Vector3 } from 'three'
import { ramp } from '../../core/math'
import { Chain, type Pose } from '../../core/rig'

const outward = new Vector3(0, 0, 1)
const { sin, sqrt } = Math

function spare(p: Pose, hand: number) {
  const arm = p.limbs[hand]
  const other = p.limbs[1 - hand]
  const left = p.limbs[2]
  const right = p.limbs[3]
  return (
    arm.grip === 'ledge' &&
    arm.load < 165 &&
    other.load < 220 &&
    (other.grip === 'ledge' || other.grip === 'crimp' || other.grip === 'jam') &&
    left.grip !== 'smear' &&
    right.grip !== 'smear' &&
    left.load > 130 &&
    right.load > 130 &&
    p.effort < 0.35
  )
}

export class Idle {
  private readonly pelvis = new Vector3()
  private readonly tips = [new Vector3(), new Vector3(), new Vector3(), new Vector3()]
  private readonly adjusted = new Chain()
  private readonly axis = new Vector3()
  private last = 0
  private next = 0
  private hand = -1
  private shake = false
  lean = 0
  fingers = false

  arm(p: Pose, i: number) {
    return i === this.hand ? this.adjusted : p.limbs[i]
  }

  private settled(p: Pose, time: number) {
    const dt = time - this.last
    this.last = time
    let still = dt >= 0 && dt < 0.2 && this.pelvis.distanceToSquared(p.pelvis) < (0.0001 + 0.025 * dt) ** 2
    this.pelvis.copy(p.pelvis)
    for (let i = 0; i < 4; i++) {
      const c = p.limbs[i]
      if (
        !c.contact ||
        c.cam !== null ||
        c.hang ||
        c.strain ||
        c.fatigue > 0.55 ||
        this.tips[i].distanceToSquared(c.tip) > 0.000001
      )
        still = false
      this.tips[i].copy(c.tip)
    }
    return still && time > 0 && !p.falling && !p.panic && p.effort < 0.46
  }

  update(p: Pose, time: number) {
    this.lean = 0
    this.fingers = this.settled(p, time)
    if (!this.fingers) {
      this.next = 0
      this.hand = -1
      this.shake = false
      return
    }
    if (!this.next) this.next = time + 6.9 + 0.8 * sin(p.pelvis.x * 5 + time)
    const t = time - this.next
    if (t < 0) return
    if (this.hand < 0) {
      const lighter = p.limbs[0].load < p.limbs[1].load ? 0 : 1
      this.hand = this.shake || sin(this.next * 1.7) > 0 ? lighter : 1 - lighter
    }
    const arm = p.limbs[this.hand]
    const span = arm.root.distanceTo(arm.end)
    if (t >= 1.55 || span < 0.22 || span > 0.54 || (this.shake && !spare(p, this.hand))) {
      this.next += (this.shake ? 11.6 : 8.5) + 1.5 * sin(this.next * 1.37)
      this.shake = !this.shake
      this.hand = -1
      return
    }

    this.fingers = !this.shake
    const side = this.hand ? 1 : -1
    const shift = ramp(0, 0.55, t) * ramp(1.55, 0.83, t)
    const shake = this.shake ? ramp(0.32, 0.51, t) * ramp(1.25, 0.7, t) * sin(t * (26 - t * 3)) : 0
    const { adjusted, axis } = this
    this.lean = -side * 0.006 * shift
    adjusted.tip.copy(arm.tip)
    adjusted.normal.copy(arm.normal)
    adjusted.grip = arm.grip
    adjusted.load = arm.load
    adjusted.root.copy(arm.root)
    adjusted.root.x += this.lean
    adjusted.root.y += 0.011 * shift
    adjusted.root.z += 0.006 * shift
    adjusted.end
      .subVectors(arm.end, arm.tip)
      .applyAxisAngle(outward, side * 0.13 * shake)
      .add(arm.tip)

    const upper = arm.bend.distanceToSquared(arm.root)
    const lower = arm.bend.distanceToSquared(arm.end)
    const chord = axis.subVectors(adjusted.end, adjusted.root).length()
    const along = (upper - lower + chord * chord) / (2 * chord)
    axis.normalize()
    adjusted.bend
      .subVectors(arm.bend, adjusted.root)
      .projectOnPlane(axis)
      .setLength(sqrt(Math.max(0, upper - along * along)))
      .addScaledVector(axis, along)
      .add(adjusted.root)
  }
}
