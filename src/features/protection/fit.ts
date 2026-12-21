import { Vector3 } from 'three'
import type { Pose, RockHeight } from '../../core/rig'

type Fit = { hand: 0 | 1; point: Vector3; clip: Vector3; horizontal: boolean }
const radius = 0.66
const width = 0.04

function lip(height: RockHeight, x: number, y: number, horizontal: boolean) {
  return horizontal
    ? Math.min(height(x, y - width), height(x, y + width))
    : Math.min(height(x - width, y), height(x + width, y))
}

export function findCrack(
  height: RockHeight,
  pose: Pose,
  occupied: readonly Vector3[],
  hand?: 0 | 1,
  target?: Vector3,
): Fit | null {
  let best: Fit | null = null
  let score = Infinity
  const x0 = target?.x ?? pose.tie.x
  const y0 = target?.y ?? pose.tie.y + 0.76
  const across = target ? 8 : 75
  const up = target ? 8 : 24
  const down = target ? 8 : 57
  for (let row = -down; row <= up; row++) {
    const y = y0 + row * 0.01
    if (y < -2.25 || y > 5.6) continue
    for (let col = -across; col <= across; col++) {
      const x = x0 + col * 0.01
      if (Math.abs(x) > 1.78 || (target && row * row + col * col > 64)) continue
      const floor = height(x, y)
      const vertical = lip(height, x, y, false)
      const cross = lip(height, x, y, true)
      const horizontal = cross > vertical
      const edge = Math.max(vertical, cross)
      if (!(edge - floor > 0.023)) continue
      const dx = horizontal ? 0.012 : 0
      const dy = horizontal ? 0 : 0.012
      const depth = Math.min(
        edge - floor,
        lip(height, x - dx, y - dy, horizontal) - height(x - dx, y - dy),
        lip(height, x + dx, y + dy, horizontal) - height(x + dx, y + dy),
      )
      if (!(depth > 0.017)) continue
      if (occupied.some((p) => Math.hypot(x - p.x, y - p.y) < 0.145)) continue
      const point = new Vector3(x, y, edge - 0.012)
      let clearance = point.z + 0.148
      for (let j = 1; j <= 6; j++) {
        const h = height(x, y - j * 0.027)
        clearance = Math.max(clearance, h + 0.075)
      }
      if (clearance - point.z > 0.258) continue
      const clip = new Vector3(x, y - 0.162, clearance)
      for (const i of [0, 1] as const) {
        if (hand !== undefined && hand !== i) continue
        const shoulder = pose.limbs[i].root
        const distance = shoulder.distanceTo(point)
        if (distance > radius || shoulder.distanceTo(clip) > radius) continue
        const offset = target
          ? Math.hypot(x - x0, y - y0) * 5
          : Math.hypot(x - pose.pelvis.x - (i ? 0.42 : -0.4), 1.4 * (y - y0)) + (i ? 0 : 0.18)
        const cost = offset + 0.16 * distance - Math.min(depth, 0.07) * 1.26
        if (cost < score) {
          score = cost
          best = { hand: i, point, clip, horizontal }
        }
      }
    }
  }
  return best
}

export function nearHand(pose: Pose, point: Vector3, preferred?: 0 | 1) {
  const left = pose.limbs[0].root.distanceTo(point)
  const right = pose.limbs[1].root.distanceTo(point)
  const hand = preferred ?? (left < right ? 0 : 1)
  return (hand === 0 ? left : right) <= radius + 0.025 ? hand : null
}
