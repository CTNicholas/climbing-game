import { clamp, mix, ramp } from '../../core/math'
import type { RockHeight } from '../../core/rig'
import type { Break } from './plates'
import type { Flake } from './shelves'

export const seamLips: Flake[] = [
  [1.42, 0.83, -0.12, 0.17, 0.012, 0.19],
  [1.38, 0.19, 0.17, 0.16, 0.016, 0.21],
]

export const seamPlates: Break[] = [[-2.13, 0.61, 0.21, 0.38, 0.21, 0.027]]

const diagonalRims = [
  [-0.86, 0.36, -0.7, 0.413],
  [-0.7, 0.413, -0.6, 0.46],
  [-1.5, 0.58, -1.13, 0.71],
  [-1.13, 0.71, -0.87, 0.85],
  [-0.87, 0.85, -0.72, 0.9],
  [-0.9, 1.75, -0.84, 1.79],
  [-1.36, 2.01, -0.9, 2.21],
  [-1.38, 2.42, -1.18, 2.545],
  [-1.18, 2.545, -0.88, 2.66],
  [-0.16, 2.636, -0.05, 2.667],
  [-0.05, 2.667, 0.03, 2.704],
  [-1.5, 3.27, -1.26, 3.333],
  [-1.3, 3.61, -1.17, 3.709],
  [-1.17, 3.709, -0.86, 3.88],
  [-0.86, 3.88, -0.64, 4.028],
  [-0.64, 4.028, -0.5, 4.1],
].map(([start, base, end, top]) => ({ start, base, end, slope: (top - base) / (end - start) }))

function bevelCentre(y: number) {
  const rise = clamp(y, 1.404, 1.838) - 1.761
  return -0.835 + rise * (rise < 0 ? 0.289 : 0.616)
}

export function seamRelief(lift: RockHeight): RockHeight {
  return (x, y) => {
    const z = lift(x, y)
    if (x < -1.5 || x > 0.03 || y < 0.34 || y > 4.12) return z
    if (y > 1.38 && y < 1.85) {
      const offset = x - bevelCentre(y)
      const band = ramp(0.036, 0.02, Math.abs(offset))
      if (band) {
        const across = 0.008 + (offset - 0.008) * 1.1
        let sum = 0
        for (let i = -4; i <= 4; i++) {
          const v = y + i * 0.005
          sum += (5 - Math.abs(i)) * lift(bevelCentre(v) + across, v)
        }
        return mix(z, sum / 25, band * ramp(1.38, 1.42, y) * ramp(1.85, 1.83, y))
      }
    }
    for (const { start, base, end, slope } of diagonalRims) {
      if (x < start || x > end) continue
      const across = Math.abs(y - base - (x - start) * slope)
      if (across >= 0.015) continue
      const dy = 0.005 * slope
      const near = lift(x - 0.005, y - dy) + lift(x + 0.005, y + dy)
      const far = lift(x - 0.01, y - 2 * dy) + lift(x + 0.01, y + 2 * dy)
      const along = ramp(0.005, 0.025, Math.min(x - start, end - x))
      return mix(z, (2 * (z + near) + far) / 8, along * ramp(0.015, 0.007, across))
    }
    return z
  }
}
