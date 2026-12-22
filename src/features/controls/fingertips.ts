import type { CameraRig } from '../camera'
import type { Contact, Granite } from '../rock'

const pixels: [number, number][] = []
for (let dx = -3; dx <= 3; dx++) {
  for (let dy = -3; dy <= 3; dy++) {
    const d = dx * dx + dy * dy
    if (d > 0 && d <= 9) pixels.push([dx, dy])
  }
}
pixels.sort(([a, b], [c, d]) => a * a + b * b - c * c - d * d)

export function* nearFingertips(wall: Granite, rig: CameraRig, aim: Contact) {
  const { x, y, z } = rig.project(aim.point)
  if (Math.abs(z) >= 1 || x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) return
  for (const [dx, dy] of pixels) {
    const hit = rig.pick(x + dx, y + dy)?.point
    if (!hit || hit.distanceToSquared(aim.point) > 0.02 ** 2) continue
    const patch = wall.contact(hit.x, hit.y, false)
    if (Math.abs(patch.point.z - hit.z) < 0.001) yield patch
  }
}
