import { Euler, Vector3, type PerspectiveCamera } from 'three'
import { clamp } from '../../core/math'
import type { Pose, RockHeight } from '../../core/rig'

export class FreeCamera {
  private orientation = new Euler(0, 0, 0, 'YXZ')
  private velocity = new Vector3()
  private wish = new Vector3()
  private origin = new Vector3()
  active = false

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly height: RockHeight,
  ) {}

  toggle(head?: Vector3) {
    this.active = !this.active
    this.velocity.setScalar(0)
    if (this.active) {
      this.origin.copy(this.camera.position)
      if (head) {
        this.camera.position.set(head.x + 0.84, head.y + 0.2, head.z + 1.64)
        this.camera.lookAt(head.x, head.y - 0.2, head.z)
        this.camera.fov = 48
        this.camera.near = 0.04
        this.camera.updateProjectionMatrix()
      }
      this.orientation.setFromQuaternion(this.camera.quaternion, 'YXZ')
    } else this.camera.position.copy(this.origin)
  }

  turn(right: number, down: number) {
    this.orientation.y -= right
    this.orientation.x = clamp(this.orientation.x - down, -1.53, 1.53)
  }

  fly(right: number, up: number, forward: number, dt: number, fast: boolean) {
    const p = this.camera.position
    this.wish.set(right, 0, -forward).applyEuler(this.orientation)
    this.wish.y += up
    this.wish.clampLength(0, 1).multiplyScalar(fast ? 4.4 : 1.56)
    this.velocity.lerp(this.wish, 1 - Math.exp(-dt * 15))
    p.addScaledVector(this.velocity, dt)
    p.x = clamp(p.x, -6, 6)
    p.y = clamp(p.y, -3, 9)
  }

  private clear(center: Vector3, radius: number) {
    const p = this.camera.position
    if (p.distanceToSquared(center) >= radius * radius) return
    const direction = this.wish.subVectors(p, center).normalize()
    if (direction.lengthSq() < 0.5) direction.set(0, 0, 1)
    p.copy(center).addScaledVector(direction, radius)
    this.velocity.addScaledVector(direction, -Math.min(this.velocity.dot(direction), 0))
  }

  update(pose: Pose) {
    this.clear(pose.pelvis, 0.27)
    this.clear(pose.chest, 0.25)
    this.clear(pose.head, 0.23)
    const p = this.camera.position
    p.z = clamp(p.z, this.height(p.x, p.y) + 0.17, 9)
    this.camera.rotation.copy(this.orientation)
    this.camera.updateMatrixWorld()
  }
}
