import { Vector3 } from 'three'
import type { CameraRig } from '../camera'
import type { Contact, Granite } from '../rock'

type Offset = [number, number]
const radius = 30
const sameEdge = 4.5
const maxDepth = 0.03
const pixels: Offset[] = []
const refine: Offset[] = []
const rings: Offset[] = []
for (let dx = -4; dx <= 4; dx++) {
  for (let dy = -4; dy <= 4; dy++) {
    const d = dx * dx + dy * dy
    if (d > 0 && d <= 9) pixels.push([dx, dy])
    if (d > 0 && d <= sameEdge ** 2) refine.push([dx, dy])
  }
}
pixels.sort(([a, b], [c, d]) => a * a + b * b - c * c - d * d)
pixels.push([0, 4], [-1, 4], [1, 4], [0, 5])
for (const r of [4, 8, 12, 16, 20, 24, 27, radius]) {
  const count = Math.ceil((Math.PI * r) / 16) * 8
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count
    rings.push([r * Math.cos(angle), r * Math.sin(angle)])
  }
}

function onScreen({ x, y, z }: Vector3) {
  return Math.abs(z) < 1 && x >= 0 && x < innerWidth && y >= 0 && y < innerHeight
}

function pixelsSquared(a: Vector3, b: Vector3) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2
}

function connected(wall: Granite, from: Vector3, to: Vector3) {
  if (Math.abs(to.z - from.z) > maxDepth) return false
  const steps = Math.min(24, Math.ceil(from.distanceTo(to) / 0.01))
  const point = new Vector3()
  for (let i = 1; i < steps; i++) {
    point.lerpVectors(from, to, i / steps)
    if (Math.abs(wall.height(point.x, point.y) - point.z) > maxDepth) return false
  }
  return true
}

export function nearFingertips(
  wall: Granite,
  rig: CameraRig,
  aim: Contact,
  foot: boolean,
  better: (patch: Contact) => 'medium' | 'good' | undefined,
  crossed?: Contact,
) {
  const center = rig.project(aim.point)
  const visible = (patch: Contact, screen: Vector3) => {
    const hit = rig.pick(screen.x, screen.y)
    return hit && hit.point.distanceToSquared(patch.point) < 0.001 ** 2
  }
  if (!onScreen(center) || !visible(aim, center)) return
  let nearest: Contact | undefined
  const screen = new Vector3()
  for (const [dx, dy] of pixels) {
    screen.set(center.x + dx, center.y + dy, center.z)
    if (!onScreen(screen)) continue
    const hit = rig.pick(screen.x, screen.y)?.point
    const below = dy > 3
    if (!hit || hit.distanceToSquared(aim.point) > (below ? 0.025 : 0.02) ** 2) continue
    if (below && hit.y >= aim.point.y) continue
    const patch = wall.contact(hit.x, hit.y, foot)
    if (Math.abs(patch.point.z - hit.z) >= 0.001) continue
    const grade = better(patch)
    if (!grade || !connected(wall, aim.point, patch.point)) continue
    if (grade === 'good') return patch
    nearest ??= patch
  }
  if (!nearest && crossed && better(crossed)) {
    rig.project(crossed.point, screen)
    if (
      onScreen(screen) &&
      pixelsSquared(screen, center) <= radius ** 2 &&
      connected(wall, aim.point, crossed.point) &&
      visible(crossed, screen)
    )
      return crossed
  }

  function search(origin: Contact, offsets: Offset[]) {
    const at = rig.project(origin.point)
    const greenOnly = origin !== aim
    const eye = rig.camera.position
    const point = new Vector3()
    const candidates: { patch: Contact; distanceSq: number }[] = []
    for (const [dx, dy] of offsets) {
      point.set((2 * (at.x + dx)) / innerWidth - 1, 1 - (2 * (at.y + dy)) / innerHeight, at.z)
      point.unproject(rig.camera)
      const scale = (origin.point.z - eye.z) / (point.z - eye.z)
      if (!(scale > 0 && scale < 2)) continue
      point.lerpVectors(eye, point, scale)
      const patch = wall.contact(point.x, point.y, foot)
      if (Math.abs(patch.point.z - aim.point.z) > maxDepth) continue
      const grade = better(patch)
      if (!grade || (greenOnly && grade !== 'good')) continue
      rig.project(patch.point, screen)
      const distanceSq = pixelsSquared(screen, center)
      if (!onScreen(screen) || distanceSq > radius ** 2) continue
      if (greenOnly && pixelsSquared(screen, at) > sameEdge ** 2) continue
      candidates.push({ patch, distanceSq })
    }
    candidates.sort((a, b) => a.distanceSq - b.distanceSq)
    let checks = 0
    for (const { patch } of candidates) {
      if (!connected(wall, aim.point, patch.point)) continue
      if (visible(patch, rig.project(patch.point, screen))) return patch
      if (++checks === 8) break
    }
  }
  nearest ??= search(aim, rings)
  if (nearest && better(nearest) === 'medium') return search(nearest, refine) ?? nearest
  return nearest
}
