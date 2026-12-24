import { PerspectiveCamera, Ray, Raycaster, Vector2, Vector3 } from 'three'
import { clamp, ramp } from '../../core/math'
import { type Granite } from '../rock'
import type { Pose } from '../../core/rig'
import { FreeCamera } from './free'

const offset = new Vector3(),
  at = new Vector3(),
  look = new Vector3(),
  anchor = new Vector3()
const sight = new Ray()
const { sin, cos, max, min, exp, hypot } = Math
const homePitch = 0.154,
  homeRadius = 3.6,
  followLift = 0.38

const damp = (value: number, speed: number, target: number, dt: number, omega: number) => {
  if (!dt) return [target, 0] as const
  const e = exp(-omega * dt)
  const delta = value - target
  const t = (speed + omega * delta) * dt
  return [target + (delta + t) * e, (speed - omega * t) * e] as const
}

export class CameraRig {
  readonly camera = new PerspectiveCamera(41.5, 1, 0.036, 18000)
  private readonly raycaster = new Raycaster()
  private readonly pointer = new Vector2()
  private readonly focus = new Vector3()
  private readonly focusSpeed = new Vector3()
  private readonly track = new Vector3()
  private readonly roaming: FreeCamera
  private readonly eyeTarget = new Vector3()
  private readonly eyePosition = new Vector3()
  private readonly eyeSpeed = new Vector3()
  private enteringEye = false
  private baseRadius = homeRadius
  private readonly homeYaw: number
  private yaw = 0
  private pitch = homePitch
  private yawGoal = 0
  private pitchGoal = homePitch
  private yawSpeed = 0
  private pitchSpeed = 0
  private turned = false
  private radius = homeRadius
  private radiusSpeed = 0
  private lens = 84
  private azimuth = 0
  private elevation = -0.2
  private azimuthSpeed = 0
  private elevationSpeed = 0
  private partnerWeight = 0
  private partnerTrack?: Vector3
  private eye = false
  private wide = 0
  wallFocus = 1
  partner: Vector3 | null = null
  scoping = false
  get firstPerson() {
    return this.eye && !this.scoping && !this.free
  }
  get free() {
    return this.roaming.active
  }
  locked = false
  private frontal = false
  constructor(
    private wall: Granite,
    p: Pose,
  ) {
    this.homeYaw = wall.face === 'needle' ? 0.29 : 0.56
    this.roaming = new FreeCamera(this.camera, wall.height)
    this.resize()
    this.reset(p)
  }
  resize() {
    this.camera.aspect = innerWidth / innerHeight
    this.camera.updateProjectionMatrix()
  }
  reset(p: Pose) {
    if (this.free) this.roaming.toggle()
    this.locked = this.eye = this.frontal = this.scoping = false
    this.turned = this.enteringEye = false
    this.wide = 0
    this.yaw = this.yawGoal = this.homeYaw
    this.pitch = this.pitchGoal = homePitch
    this.baseRadius = homeRadius
    this.radius = homeRadius
    this.azimuth = 0
    this.elevation = -0.2
    this.lens = 84
    this.radiusSpeed = this.azimuthSpeed = this.elevationSpeed = 0
    this.partnerWeight = this.yawSpeed = this.pitchSpeed = 0
    this.eyeSpeed.setScalar(0)
    this.focusSpeed.set(0, 0, 0)
    this.partner = null
    this.partnerTrack = undefined
    this.update(p, 0)
  }
  front() {
    this.frontal = !this.turned && !this.frontal
    this.turned = this.eye = false
    this.yawGoal = this.frontal ? 0 : this.homeYaw
    this.pitchGoal = this.frontal ? 0.102 : homePitch
    this.baseRadius = this.frontal ? homeRadius * 1.1 : homeRadius
  }
  pov(p: Pose) {
    this.eye = !this.eye
    this.enteringEye = this.eye
    this.eyePosition.copy(p.head)

    const [left, right] = p.limbs
    at.lerpVectors(left.tip, right.tip, 0.5).sub(p.head)
    const depth = max(0.14, -at.z)
    this.azimuth = clamp(-0.76 * Math.atan2(at.x, depth), -0.7, 0.7)
    this.elevation = clamp(Math.atan2(at.y - 0.025, Math.hypot(at.x, depth)), -0.72, 0.81)
    this.azimuthSpeed = this.elevationSpeed = 0
  }
  toggleFree() {
    this.roaming.toggle(this.firstPerson ? this.eyePosition : undefined)
    this.locked = this.scoping = false
  }
  fly(right: number, up: number, forward: number, dt: number, fast: boolean) {
    if (this.free) this.roaming.fly(right, up, forward, dt, fast)
  }
  turn(right: number, down: number) {
    if (this.free) return this.roaming.turn(right, down)
    if (this.locked || this.scoping || (!right && !down)) return
    if (this.eye) {
      this.azimuth -= right
      this.elevation = clamp(this.elevation - down, -1.52, 1.48)
      this.azimuthSpeed = this.elevationSpeed = 0
    } else {
      this.turned = true
      this.yawGoal = clamp(this.yawGoal - right, -1.42, 1.42)
      this.pitchGoal = clamp(this.pitchGoal + down, -0.7, 0.92)
    }
  }

  follow(point: Vector3, dt: number) {
    if (!this.firstPerson) return
    at.subVectors(point, this.camera.position)
    const yaw = Math.atan2(-at.x, -at.z)
    const pitch = Math.atan2(at.y, hypot(at.x, at.z))
    const margin = (this.lens * Math.PI) / 760
    const turn = (d: number, free: number) => d - clamp(d, -free, free)
    const targetYaw =
      this.azimuth + turn(Math.atan2(sin(yaw - this.azimuth), cos(yaw - this.azimuth)), margin)
    const targetPitch = this.elevation + turn(pitch - this.elevation, margin * 0.42)
    ;[this.azimuth, this.azimuthSpeed] = damp(this.azimuth, this.azimuthSpeed, targetYaw, dt, 18)
    ;[this.elevation, this.elevationSpeed] = damp(
      this.elevation,
      this.elevationSpeed,
      clamp(targetPitch, -1.52, 1.52),
      dt,
      18,
    )
  }
  private focusLens(dt: number) {
    let near = 1
    if (this.free || this.firstPerson) {
      sight.origin.copy(this.camera.position)
      this.camera.getWorldDirection(sight.direction)
      near = Number(!!this.wall.ray(sight, 14))
    }
    this.wallFocus += (near - this.wallFocus) * (dt ? 1 - exp(-6.5 * dt) : 1)
  }
  update(p: Pose, dt: number) {
    if (this.free) {
      this.roaming.update(p)
      this.focusLens(dt)
      return
    }
    const overview = Number(this.scoping)
    if (this.locked && !overview && this.wide < 0.001) return
    const camera = this.camera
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
      const azimuth = this.azimuth
      const elevation = this.elevation
      const turn = clamp(-cos(azimuth))

      const dip = ramp(-0.24, -0.78, elevation) * (1 - turn)
      offset.set(
        -sin(azimuth) * (0.091 + 0.074 * turn) * (1 - dip),
        0.021 - 0.128 * dip,
        -cos(azimuth) * (0.064 + 0.148 * turn) - 0.084 * dip,
      )
      const reset = this.enteringEye || !dt
      this.enteringEye = false
      if (reset || p.falling || p.head.distanceToSquared(this.eyeTarget) > 0.018 ** 2)
        this.eyeTarget.copy(p.head)
      for (const axis of ['x', 'y', 'z'] as const) {
        ;[this.eyePosition[axis], this.eyeSpeed[axis]] = damp(
          this.eyePosition[axis],
          this.eyeSpeed[axis],
          this.eyeTarget[axis],
          reset ? 0 : dt,
          p.falling ? 23 : 15,
        )
      }
      camera.position.copy(this.eyePosition).add(offset)
      camera.position.z = max(
        camera.position.z,
        this.wall.height(camera.position.x, camera.position.y) + 0.115,
      )
      camera.rotation.set(elevation, azimuth, 0, 'YXZ')
    } else {
      let top = p.head.y,
        bottom = p.pelvis.y
      for (const limb of p.limbs) {
        top = max(top, limb.tip.y, limb.end.y)
        bottom = min(bottom, limb.tip.y, limb.end.y)
      }
      const fall = Number(p.falling)
      const targetY = p.pelvis.y + (p.falling ? 0.005 : followLift)
      const follow = (v: number, target: number, band: number) =>
        dt ? clamp(v, target - band, target + band) : target
      this.track.x = follow(this.track.x, p.pelvis.x, p.falling ? 0.105 : 0.24 - 0.11 * narrow)
      this.track.y = follow(this.track.y, targetY, p.falling ? 0.075 : 0.115)
      this.track.z = follow(this.track.z, p.pelvis.z, 0.079)
      const surveyY = max(this.track.y + 0.38, (bottom + 4.98) * 0.5)
      anchor.set(this.track.x - 0.032, this.track.y, this.track.z + 0.019)
      anchor.z = max(this.wall.height(anchor.x, anchor.y) + 0.095, anchor.z)
      if (this.partner) {
        const other = (this.partnerTrack ??= this.partner.clone())
        other.x = follow(other.x, this.partner.x, 0.21)
        other.y = follow(other.y, this.partner.y, 0.115)
        other.z = follow(other.z, this.partner.z, 0.079)
        const dx = other.x - this.track.x
        const dy = other.y - (this.track.y - followLift)
        const dz = other.z - this.track.z
        const mix = 1 - ramp(1.32, 2.95, hypot(dx, dy * 0.93, dz * 0.4))
        this.partnerWeight +=
          (mix - this.partnerWeight) * (dt ? 1 - exp(-dt * (mix > this.partnerWeight ? 3.5 : 5)) : 1)
        if (this.partnerWeight > 0.001) {
          anchor.x += clamp(dx, -1.85, 1.85) * 0.44 * this.partnerWeight
          anchor.y += clamp(dy * 0.33, -0.21, 0.2) * this.partnerWeight * (1 - this.wide)
        }
      } else {
        this.partnerTrack = undefined
        this.partnerWeight *= dt ? exp(-dt * 5.5) : 0
      }
      const followOmega = p.falling ? 12 : 7.7
      ;[this.focus.x, this.focusSpeed.x] = damp(this.focus.x, this.focusSpeed.x, anchor.x, dt, followOmega)
      ;[this.focus.y, this.focusSpeed.y] = damp(this.focus.y, this.focusSpeed.y, anchor.y, dt, followOmega)
      ;[this.focus.z, this.focusSpeed.z] = damp(this.focus.z, this.focusSpeed.z, anchor.z, dt, followOmega)
      look.copy(this.focus)
      look.y += (surveyY - look.y) * this.wide

      ;[this.yaw, this.yawSpeed] = damp(this.yaw, this.yawSpeed, this.yawGoal, dt, 24)
      ;[this.pitch, this.pitchSpeed] = damp(this.pitch, this.pitchSpeed, this.pitchGoal, dt, 24)
      const pitch = this.pitch * (1 - 0.82 * this.wide)
      const yaw = this.yaw * (1 - 0.58 * narrow) * (1 - 0.9 * this.wide)
      offset.set(cos(pitch) * sin(yaw), sin(pitch), cos(pitch) * cos(yaw))
      const height = 2 * Math.tan((field * Math.PI) / 360)
      const regular =
        max(this.baseRadius * (1 + 0.42 * narrow), (top - bottom + 0.29) / height) *
        (1 + fall * 0.18 + this.partnerWeight * (0.13 + 0.4 * narrow))
      const survey = max(regular + 1.45, (5.59 - bottom) / height)
      ;[this.radius, this.radiusSpeed] = damp(
        this.radius,
        this.radiusSpeed,
        regular,
        dt,
        p.falling ? 12 : 9.6,
      )
      let radius = this.radius + (survey - this.radius) * this.wide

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
    this.focusLens(dt)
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
