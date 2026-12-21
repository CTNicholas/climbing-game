import { Color, Vector3 } from 'three'
import { ramp } from '../../core/math'

const evening = 19 * 60
const blueHour = new Color(0x232e47)
const distance = new Color(0xa0b9ce)
const afterglow = new Color(0xf6b180)

export class SunPath {
  readonly direction = new Vector3()
  readonly valley = new Color()
  readonly horizon = new Color()
  minutes = evening
  daylight = 1
  direct = 1
  warm = 0

  constructor() {
    this.setTime(evening)
  }

  setTime(minutes: number) {
    if (!Number.isFinite(minutes)) return
    this.minutes = ((minutes % 1440) + 1440) % 1440
    const angle = ((750 - this.minutes) * Math.PI) / 720
    const noon = Math.cos(angle)
    const { y } = this.direction.set(Math.sin(angle), noon + 0.259, 0.36 + noon * 0.062).normalize()
    this.direct = ramp(-0.015, 0.115, y)
    this.daylight = ramp(-0.18, 0.18, y)
    this.warm = ramp(-0.12, 0.02, y) * ramp(0.56, 0.115, y)
    this.horizon
      .copy(blueHour)
      .lerp(distance, this.daylight)
      .lerp(afterglow, this.warm * 0.64)
    this.valley.setRGB(
      0.023 + 0.977 * this.daylight + 0.27 * this.warm,
      0.048 + 0.952 * this.daylight - 0.16 * this.warm,
      0.1 + 0.9 * this.daylight - 0.4 * this.warm,
    )
  }
}
