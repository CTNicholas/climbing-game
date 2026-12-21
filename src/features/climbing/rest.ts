import { Vector3 } from 'three'
import { clamp, ramp } from '../../core/math'
import { side, type Pose } from '../../core/rig'
import type { Contact, Granite } from '../rock'

export class Seat {
  readonly home: Vector3
  readonly shift: number
  readonly braces: Contact[]
  private readonly landing: Vector3[]
  weight = 0
  returning = false
  age = 0
  loose: 0 | 1

  constructor(
    p: Pose,
    guide: Vector3,
    readonly hands: [Contact, Contact],
    private wall: Granite,
    busy: 0 | 1 | null,
  ) {
    this.home = p.pelvis.clone()
    this.shift = clamp(guide.x - this.home.x, -0.41, 0.41) * 0.24
    this.loose = busy ?? (p.limbs[0].fatigue >= p.limbs[1].fatigue ? 0 : 1)
    this.braces = ([0, 1] as const).map((i) => {
      const touch = wall.contact(this.home.x + this.shift + side(i) * 0.32, this.home.y + 0.54, false)
      touch.grip = 'none'
      touch.purchase = 0
      return touch
    })
    this.landing = this.braces.map((touch) => touch.point.clone())
  }

  get braced() {
    return this.loose === 0 ? 1 : 0
  }

  get swapping() {
    return !this.returning && this.age > (this.loose ? 6.7 : 5.6)
  }

  adjust(dt: number, goal: Vector3) {
    this.age += dt
    this.weight = clamp(this.weight + dt * (this.returning ? -2.8 : 2))
    const sit = ramp(0, 1, this.weight)
    goal.set(this.shift, -0.115, 0.146).multiplyScalar(sit).add(this.home)
    const i = this.braced
    const point = this.braces[i].point
    point.lerpVectors(this.hands[i].point, this.landing[i], sit)
    point.z = this.wall.height(point.x, point.y)
    return sit
  }

  shake(velocity: Vector3, fatigue: number, dt: number) {
    const t = this.age
    const burst = ramp(0.6, 0.95, t) * ramp(2.2, 1.48, t) + 0.43 * ramp(3.2, 3.5, t) * ramp(4.1, 3.72, t)
    const strength = dt * burst * (0.55 + fatigue)
    velocity.y += strength * 5.7 * Math.sin(20 * t)
    velocity.x += side(this.loose) * strength * 3.4 * Math.sin(16 * t)
  }
}
