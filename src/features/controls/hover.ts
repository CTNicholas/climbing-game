import { Raycaster, Vector2, Vector3, type PerspectiveCamera } from 'three'
import type { Pose } from '../../core/rig'

const view = new Raycaster()
const pointer = new Vector2()
const palm = new Vector3()
const forearm = new Vector3()

function hitsBody(pose: Pose, margin = 0, hand = -1) {
  const { ray } = view
  const { head, pelvis, chest, limbs } = pose
  if (
    ray.distanceSqToSegment(pelvis, chest) < (0.16 + margin) ** 2 ||
    ray.distanceSqToSegment(limbs[0].root, limbs[1].root) < (0.083 + margin) ** 2 ||
    ray.distanceSqToPoint(head) < (0.13 + margin) ** 2
  )
    return true
  for (let i = 0; i < limbs.length; i++) {
    const { root, bend, end, tip } = limbs[i]
    const sleeve = i === hand ? forearm.lerpVectors(bend, end, 0.55) : end
    if (
      ray.distanceSqToSegment(root, bend) < (margin + (i < 2 ? 0.066 : 0.089)) ** 2 ||
      ray.distanceSqToSegment(bend, sleeve) < (margin + (i < 2 ? 0.052 : 0.06)) ** 2 ||
      (i !== hand && ray.distanceSqToSegment(end, tip) < (margin + 0.042) ** 2)
    )
      return true
  }
  return false
}

export function overClimber(pose: Pose, camera: PerspectiveCamera, cursor: Vector2) {
  pointer.set((2 * cursor.x) / innerWidth - 1, 1 - (2 * cursor.y) / innerHeight)
  view.setFromCamera(pointer, camera)
  return hitsBody(pose)
}

export function coveredHands(pose: Pose, camera: PerspectiveCamera) {
  view.ray.origin.copy(camera.position)
  let mask = 0
  for (let i = 0; i < 2; i++) {
    const { tip, end } = pose.limbs[i]
    view.ray.lookAt(palm.lerpVectors(tip, end, 0.4))
    if (hitsBody(pose, 0.1, i)) mask |= 1 << i
  }
  return mask
}
