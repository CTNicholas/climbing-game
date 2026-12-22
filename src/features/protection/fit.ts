import { Vector3 } from 'three'
import type { Pose, RockHeight } from '../../core/rig'

type Fit = { hand: 0 | 1; point: Vector3; clip: Vector3; horizontal: boolean }
type Slot = Omit<Fit, 'hand'> & { depth: number }
const radius = 0.66
const width = 0.04

function lip(height: RockHeight, x: number, y: number, horizontal: boolean) {
  return horizontal
    ? Math.min(height(x, y - width), height(x, y + width))
    : Math.min(height(x - width, y), height(x + width, y))
}

function slotAt(height: RockHeight, x: number, y: number): Slot | null {
  if (Math.abs(x) > 1.78 || y < -2.25 || y > 5.6) return null
  const floor = height(x, y)
  const vertical = lip(height, x, y, false)
  const cross = lip(height, x, y, true)
  const horizontal = cross > vertical
  const edge = Math.max(vertical, cross)
  if (!(edge - floor > 0.023)) return null
  const dx = horizontal ? 0.012 : 0
  const dy = horizontal ? 0 : 0.012
  const depth = Math.min(
    edge - floor,
    lip(height, x - dx, y - dy, horizontal) - height(x - dx, y - dy),
    lip(height, x + dx, y + dy, horizontal) - height(x + dx, y + dy),
  )
  if (!(depth > 0.017)) return null
  const point = new Vector3(x, y, edge - 0.012)
  let clearance = point.z + 0.148
  for (let j = 1; j <= 6; j++) clearance = Math.max(clearance, height(x, y - j * 0.027) + 0.075)
  if (clearance - point.z > 0.258) return null
  return { point, clip: new Vector3(x, y - 0.162, clearance), horizontal, depth }
}

function usable({ point, clip }: Slot, shoulder: Vector3, occupied: readonly Vector3[]) {
  return (
    shoulder.distanceToSquared(point) <= radius ** 2 &&
    shoulder.distanceToSquared(clip) <= radius ** 2 &&
    !occupied.some((p) => Math.hypot(point.x - p.x, point.y - p.y) < 0.145)
  )
}

const extent = 84

export class CrackSurvey {
  private x = Infinity
  private y = Infinity
  private row = -extent
  private readonly slots: Slot[] = []
  private visible: Vector3[] = []

  scan(height: RockHeight, shoulder: Vector3, age: number) {
    const margin = extent - radius * 100
    if (Math.hypot(shoulder.x * 100 - this.x, shoulder.y * 100 - this.y) > margin) {
      this.x = Math.round(shoulder.x * 100)
      this.y = Math.round(shoulder.y * 100)
      this.row = -extent
      this.slots.length = 0
    }
    const through = Math.min(1, age / 0.4) * extent * 2 - extent
    for (; this.row <= through; this.row++) {
      const across = Math.floor(Math.sqrt(extent ** 2 - this.row ** 2))
      for (let col = -across; col <= across; col++) {
        const slot = slotAt(height, (this.x + col) / 100, (this.y + this.row) / 100)
        if (slot) this.slots.push(slot)
      }
    }
  }

  open(shoulder: Vector3, occupied: readonly Vector3[]) {
    const next = this.slots.filter((s) => usable(s, shoulder, occupied)).map((s) => s.point)
    if (next.length !== this.visible.length || next.some((p, i) => p !== this.visible[i])) this.visible = next
    return this.visible
  }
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
    for (let col = -across; col <= across; col++) {
      if (target && row * row + col * col > 64) continue
      const x = x0 + col * 0.01
      const slot = slotAt(height, x, y)
      if (!slot) continue
      const { point, clip, horizontal, depth } = slot
      for (const i of [0, 1] as const) {
        if (hand !== undefined && hand !== i) continue
        const shoulder = pose.limbs[i].root
        if (!usable(slot, shoulder, occupied)) continue
        const distance = shoulder.distanceTo(point)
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
