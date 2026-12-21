import { PerspectiveCamera, Ray, Raycaster, Vector2, Vector3 } from 'three'
import { clamp, ramp } from './core/math'
import { type Granite } from './features/rock'
import type { Pose } from './core/rig'

const offset = new Vector3(),
  at = new Vector3(),
  look = new Vector3()
const sight = new Ray()
const { sin, cos, max, min, exp } = Math
const homeYaw = 1.035,
  homePitch = 0.243,
  homeRadius = 2.435

export class CameraRig {
  readonly camera = new PerspectiveCamera(41.5, 1, 0.036, 18000)
  private readonly raycaster = new Raycaster()
  private readonly pointer = new Vector2()
  private readonly focus = new Vector3()
  private readonly pan = new Vector2()
  private yaw = homeYaw
  private pitch = homePitch
  private radius = homeRadius
  private lens = 84
  private azimuth = 0
  private elevation = -0.2
  private eye = false
  private wide = 0
  scoping = false
  get firstPerson() {
    return this.eye && !this.scoping
  }
  locked = false
  private frontal = false
  constructor(
    private wall: Granite,
    p: Pose,
  ) {
    this.resize()
    this.reset(p)
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
  }
  reset(p: Pose) {
    this.locked = this.eye = this.frontal = this.scoping = false
    this.wide = 0
    this.yaw = homeYaw
    this.pitch = homePitch
    this.radius = homeRadius
    this.azimuth = 0
    this.elevation = -0.2
    this.lens = 84
    this.pan.set(0, 0)
    this.update(p, 0)
  }
  front() {
    this.frontal = !this.frontal
    this.eye = false
    this.yaw = this.frontal ? 0.026 : homeYaw
    this.pitch = this.frontal ? 0.044 : homePitch
    this.radius = this.frontal ? 3.53 : homeRadius
    this.pan.set(0, 0)
  }
  pov(p: Pose) {
    this.eye = !this.eye
    // Frame the hands once on entry. Leave the view under the player's
    // control as soon as they start moving or looking around.
    const [left, right] = p.limbs
    at.lerpVectors(left.tip, right.tip, 0.5).sub(p.head)
    const depth = max(0.14, -at.z)
    this.azimuth = clamp(-0.76 * Math.atan2(at.x, depth), -0.7, 0.7)
    this.elevation = clamp(Math.atan2(at.y - 0.025, Math.hypot(at.x, depth)), -0.72, 0.81)
  }
  rotate(dx: number, dy: number, pan = false) {
    if (this.firstPerson) {
      this.azimuth -= dx * 0.0044
      this.elevation = clamp(this.elevation - dy * 0.0044, -1.52, 1.52)
    } else if (pan) {
      this.pan.x = clamp(this.pan.x - dx * this.radius * 0.0013, -1.08, 1.08)
      this.pan.y = clamp(this.pan.y + dy * this.radius * 0.0013, -1.7, 3.2)
    } else {
      this.yaw = clamp(this.yaw - dx * 0.0052, -1.486, 1.486)
      this.pitch = clamp(this.pitch + dy * 0.0052, -1.35, 1.471)
    }
  }
  zoom(scroll: number) {
    if (this.firstPerson) this.lens = clamp(this.lens * exp(scroll * 0.00071), 40, 103)
    else this.radius = clamp(this.radius * exp(scroll * 0.00089), 0.83, 8.5)
  }
  // A shoe can be well below the eye camera. Look towards an off-screen
  // limb as it is steered, with a dead band so small reaches don't shake
  // the view. Mouse aiming and manual camera turns never call this.
  follow(point: Vector3, dt: number) {
    if (!this.firstPerson) return
    at.subVectors(point, this.camera.position)
    const yaw = Math.atan2(-at.x, -at.z) - this.azimuth
    const pitch = Math.atan2(at.y, Math.hypot(at.x, at.z)) - this.elevation
    const margin = (this.lens * Math.PI) / 740
    const turn = (d: number, free: number) => (d - clamp(d, -free, free)) * (1 - exp(-dt * 11))
    this.azimuth += turn(Math.atan2(sin(yaw), cos(yaw)), margin * this.camera.aspect)
    this.elevation = clamp(this.elevation + turn(pitch, margin * 0.44), -1.52, 1.52)
  }
  update(p: Pose, dt: number) {
    const overview = Number(this.scoping)
    if (this.locked && !overview && this.wide < 0.001) return
    const camera = this.camera
    const k = dt ? 1 - exp(-dt * (p.falling ? 11 : 6.6)) : 1
    this.wide += (overview - this.wide) * (this.eye || !dt ? 1 : 1 - exp(-dt * 11))
    const narrow = clamp(1.12 - camera.aspect)
    const field = this.firstPerson ? this.lens : 41.5 + 20 * narrow
    const near = this.firstPerson ? 0.018 : 0.045
    if (camera.fov !== field || camera.near !== near) {
      camera.fov = field
      camera.near = near
      camera.updateProjectionMatrix()
    }
    if (this.firstPerson) {
      // The head is hidden for this lens, the rest of the body is unchanged.
      // Turning to inspect the drop also moves the eye around the neck;
      // looking over a shoulder shouldn't aim back down through the collar.
      const turn = clamp(-cos(this.azimuth))
      // Tuck the chin between the arms when looking down at a shoe. Simply
      // yawing from a fixed eye puts the near shoulder across the sightline.
      const dip = ramp(-0.24, -0.78, this.elevation) * (1 - turn)
      offset.set(
        -sin(this.azimuth) * (0.091 + 0.074 * turn) * (1 - dip),
        0.021 - 0.128 * dip,
        -cos(this.azimuth) * (0.064 + 0.148 * turn) - 0.084 * dip,
      )
      at.copy(p.head).add(offset)
      at.z = max(at.z, this.wall.height(at.x, at.y) + 0.119)
      camera.position.copy(at)
      camera.rotation.set(this.elevation, this.azimuth, 0, 'YXZ')
    } else {
      at.copy(p.pelvis)
      at.x += this.pan.x + (this.frontal ? 0.041 : -0.037)
      at.y += this.pan.y + (p.falling ? -0.096 : this.frontal ? 0.138 : 0.173) + this.wide * 0.94
      at.z += 0.019
      at.z = max(this.wall.height(at.x, at.y) + 0.095, at.z)
      this.focus.lerp(at, k)
      look.copy(this.focus)
      const pitch = this.pitch * (1 - 0.7 * this.wide)
      const yaw = this.yaw * (1 - 0.6 * narrow) * (1 - 0.75 * this.wide)
      offset.set(cos(pitch) * sin(yaw), sin(pitch), cos(pitch) * cos(yaw))
      let radius =
        (this.radius + max(0, 7.6 - this.radius) * this.wide) * (1 + 0.48 * narrow) * (p.falling ? 1.12 : 1)
      // Orbit as close to the wall as possible without ever crossing a flake.
      for (let i = 0; i < 8; i++) {
        sight.set(look, offset)
        const hit = this.wall.ray(sight, radius + 0.1)
        if (!hit) break
        if (hit.distance > 0.97) {
          radius = min(radius, hit.distance - 0.105)
          break
        }
        offset.z += 0.17
        offset.normalize()
      }
      camera.position.copy(look).addScaledVector(offset, radius)
      camera.position.z = max(
        camera.position.z,
        this.wall.height(camera.position.x, camera.position.y) + 0.16,
      )
      if (camera.position.distanceTo(p.head) < 0.32)
        camera.position.z = max(camera.position.z, p.head.z + 0.32)
      camera.lookAt(look)
    }
    camera.updateMatrixWorld()
  }
  pick(x: number, y: number) {
    this.pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    return this.wall.ray(this.raycaster.ray)
  }
  project(point: Vector3, out = new Vector3()) {
    out.copy(point).project(this.camera)
    out.x = (out.x + 1) * innerWidth * 0.5
    out.y = (1 - out.y) * innerHeight * 0.5
    return out
  }
}
