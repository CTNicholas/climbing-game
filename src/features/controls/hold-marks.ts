import { Vector3 } from 'three'
import { clamp, ramp } from '../../core/math'
import { side, type Limb } from '../../core/rig'
import type { CameraRig } from '../camera'
import type { Climb, HoldQuality } from '../climbing'

export class HoldMarks {
  private readonly el = document.getElementById('hold-quality')!
  private readonly screen = new Vector3()
  private limb: Limb | null = null
  private since = 0
  private continuing = false

  show(i: Limb, quality: HoldQuality, time: number, continuing: boolean) {
    this.limb = i
    this.since = time
    this.continuing = continuing
    this.el.dataset.quality = quality
    this.el.setAttribute('aria-label', `${quality} hold`)
    this.el.hidden = false
  }

  clear() {
    if (this.limb === null) return
    this.limb = null
    this.el.hidden = true
  }

  draw(game: Climb, rig: CameraRig) {
    const i = this.limb
    if (i === null) return
    const age = game.time - this.since
    const limb = game.pose.limbs[i]
    const lifetime = this.continuing ? 0.47 : 0.9
    const moving = game.moving
    if (age >= lifetime || !limb.contact || (moving !== null && (!this.continuing || moving === i)))
      return this.clear()

    const { x, y, z } = rig.project(limb.tip, this.screen)
    if (Math.abs(z) >= 1 || x < 0 || x > innerWidth || y < 0 || y > innerHeight) return this.clear()
    const above = y > innerHeight - 46 || (i < 2 && y > 46)
    const left = Math.round(clamp(x + side(i) * 12, 18, innerWidth - 18))
    const top = Math.round(y + (above ? -32 : 32))
    this.el.style.transform = `translate3d(${left}px, ${top}px, 0)`
    this.el.style.opacity = String(ramp(0, 0.09, age) * ramp(lifetime, lifetime * 0.59, age))
  }
}
