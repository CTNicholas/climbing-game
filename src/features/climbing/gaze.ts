import { Euler, Quaternion, Vector3 } from 'three'
import { clamp } from '../../core/math'
import { headOffset, neckBase, type Pose, type RockHeight } from '../../core/rig'

export class Gaze {
  private readonly lead = new Quaternion()
  private readonly frame = new Quaternion()
  private readonly rotation = new Euler()
  private readonly direction = new Vector3()
  private readonly axis = new Vector3()

  update(p: Pose, look: Vector3, verticalSpeed: number, height: RockHeight, dt: number) {
    const { lead, frame, rotation, direction, axis } = this
    p.neck.set(0, 0.123, -0.018).applyQuaternion(p.chestQ).add(p.chest)
    direction.subVectors(look, p.neck).applyQuaternion(frame.copy(p.chestQ).invert())
    const across = Math.max(0.34, Math.hypot(direction.x, direction.z))
    const pitch = p.falling
      ? clamp(verticalSpeed * 0.12 - 0.16, -0.41, 0.19)
      : clamp(0.61 * Math.atan2(direction.y - 0.122, across) - 0.04, -0.57, 0.41)
    const yaw = clamp(0.72 * Math.atan2(-direction.x, Math.max(0.3, -direction.z)), -0.79, 0.79)
    const roll = clamp(axis.set(0, 1, 0).applyQuaternion(p.chestQ).x * 0.42, -0.11, 0.11)
    frame.setFromEuler(rotation.set(pitch, yaw, roll, 'YXZ')).premultiply(p.chestQ)
    if (!dt) p.headQ.copy(lead.copy(frame))
    else {
      lead.slerp(frame, 1 - Math.exp(-dt * 9))
      const turn = p.headQ.angleTo(lead) * (1 - Math.exp(-dt * 8))
      p.headQ.rotateTowards(lead, Math.min(dt * 2.18, turn))
    }

    frame.slerpQuaternions(p.chestQ, p.headQ, 0.22)
    axis.set(0, 0.1475, -0.012).applyQuaternion(frame)
    neckBase(p, p.head).add(axis).add(headOffset(p, direction))
    const retreat = Math.max(0, height(p.head.x, p.head.y) + 0.152 - p.head.z)
    p.chest.z += retreat
    p.neck.z += retreat
    p.head.z += retreat
  }
}
