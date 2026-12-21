import { clamp, ramp } from '../../core/math'
import type { Pose } from '../../core/rig'

export class Breathing {
  private phase = 0

  reset(p: Pose, guest: boolean) {
    this.phase = guest ? 3.6 : 0.85
    p.breathRate = 12
    this.update(p, 0, 0)
  }

  update(p: Pose, time: number, dt: number) {
    const [l, r, a, b] = p.limbs
    const pressure = Math.max(l.strain, r.strain, a.strain, b.strain)
    const calm = 12.2 + 0.57 * Math.sin(time * 0.37) + 0.38 * Math.sin(0.94 * time)
    const demand = 6.4 * ramp(0.27, 0.94, p.effort) + 10.5 * pressure + 12 * p.panic
    const target = Math.min(37, calm + demand)
    const response = target > p.breathRate ? 1.2 + 3.6 * pressure : 0.42
    p.breathRate += (target - p.breathRate) * (1 - Math.exp(-dt * response))
    this.phase += (dt * p.breathRate * Math.PI) / 30
    const phase = this.phase + 0.23 * (1 - Math.cos(this.phase))
    p.airflow = Math.sin(phase)
    p.breath = -Math.cos(phase) * (0.8 + 0.2 * clamp(demand / 11))
  }
}
