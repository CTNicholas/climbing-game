import {
  CatmullRomCurve3,
  CylinderGeometry,
  DataTexture,
  DoubleSide,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  UnsignedByteType,
  Vector3,
} from 'three'
import { mix, ramp } from '../../core/math'
import type { Pose } from '../../core/rig'

export type CamSite = { slot: number; point: Vector3; clip: Vector3; clipped: boolean; horizontal?: boolean }

const MAX = 5
const RIGHT = new Vector3(1, 0, 0)
const FORWARD = new Vector3(0, 0, 1)
const scratch = {
  axisY: new Vector3(),
  axisX: new Vector3(),
  axisZ: new Vector3(),
  delta: new Vector3(),
  point: new Vector3(),
  clip: new Vector3(),
  local: new Vector3(),
  basis: new Matrix4(),
  inverse: new Quaternion(),
}
const stemCurve = new CatmullRomCurve3([
  new Vector3(0, 0, 0),
  new Vector3(0.002, -0.042, 0.016),
  new Vector3(-0.002, -0.077, 0.023),
  new Vector3(0, -0.109, 0.022),
])
const bodyCurve = new CatmullRomCurve3([
  new Vector3(0.029, 0.022, 0),
  new Vector3(0.016, 0.043, 0),
  new Vector3(-0.009, 0.046, 0),
  new Vector3(-0.028, 0.03, 0),
  new Vector3(-0.034, 0.01, 0),
  new Vector3(-0.032, -0.03, 0),
  new Vector3(-0.01, -0.057, 0),
  new Vector3(0.019, -0.052, 0),
  new Vector3(0.034, -0.018, 0),
])

function weave() {
  const n = 64
  const data = new Uint8Array(n * n * 4)
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const warp = ((x >> 1) ^ (y >> 1)) & 1
      const grain = Math.sin(x * 77.3 + y * 33.1) * 731.2
      const shade = 164 + warp * 22 + (grain - Math.floor(grain) - 0.5) * 36
      data[i++] = shade
      data[i++] = shade * 0.9
      data[i++] = shade * 0.78
      data[i++] = 255
    }
  }
  const map = new DataTexture(data, n, n, undefined, UnsignedByteType)
  map.colorSpace = SRGBColorSpace
  map.wrapS = map.wrapT = RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

function createCamHead(material: MeshStandardMaterial) {
  const g = new Group()
  const axle = new Mesh(new CylinderGeometry(0.0026, 0.0026, 0.044, 12), material)
  axle.rotation.z = Math.PI * 0.5
  axle.castShadow = axle.receiveShadow = true
  const axle2 = axle.clone()
  axle.position.y = 0.008
  axle2.position.y = -0.008
  g.add(axle, axle2)
  for (let i = 0; i < 4; i++) {
    const lobe = new Mesh(new TorusGeometry(0.014, 0.0048, 11, 22, Math.PI * 1.16), material)
    lobe.castShadow = lobe.receiveShadow = true
    lobe.rotation.y = (i & 1 ? -1 : 1) * Math.PI * 0.46
    lobe.rotation.z = (i < 2 ? 1 : -1) * Math.PI * 0.35
    lobe.position.y = i < 2 ? 0.008 : -0.008
    lobe.position.x = i & 1 ? 0.006 : -0.006
    g.add(lobe)
    const tooth = new Mesh(new TorusGeometry(0.014, 0.0014, 6, 20, Math.PI * 1.16), material)
    tooth.castShadow = tooth.receiveShadow = true
    tooth.rotation.copy(lobe.rotation)
    tooth.position.copy(lobe.position)
    tooth.scale.setScalar(1.06)
    g.add(tooth)
  }
  return g
}

type CamInstance = {
  root: Group
  textile: Mesh
  biner: Group
  gate: Group
  lock: Mesh
  timer: number
  clipped: boolean
}

export class Hardware {
  readonly group = new Group()
  private pool: CamInstance[] = []
  private live = new Uint8Array(MAX)
  private held: CamSite = { slot: -1, point: new Vector3(), clip: new Vector3(), clipped: false }
  private readonly handOffset = new Vector3()
  private side = 0
  private swing = 0
  private seating = 0

  constructor() {
    this.group.name = 'hardware'
    this.group.position.set(0, 0, 0)
    const metal = new MeshStandardMaterial({
      color: 0xd5d8dd,
      metalness: 0.78,
      roughness: 0.26,
      envMapIntensity: 1.35,
    })
    const accentA = new MeshStandardMaterial({ color: 0xb8842f, metalness: 0.72, roughness: 0.34 })
    const accentB = new MeshStandardMaterial({ color: 0x518dbe, metalness: 0.67, roughness: 0.32 })
    const stem = new MeshStandardMaterial({ color: 0x656a72, metalness: 0.5, roughness: 0.43 })
    const sling = new MeshStandardMaterial({
      map: weave(),
      color: 0xc8a065,
      roughness: 0.87,
      metalness: 0.04,
      side: DoubleSide,
      bumpScale: 0.00008,
    })
    const stemMesh = new Mesh(new TubeGeometry(stemCurve, 20, 0.0031, 8, false), stem)
    stemMesh.castShadow = stemMesh.receiveShadow = true
    const loop = new CatmullRomCurve3(
      [
        new Vector3(-0.003, -0.075, 0.019),
        new Vector3(0.003, -0.11, 0.021),
        new Vector3(0, -0.16, -0.004),
        new Vector3(-0.003, -0.168, 0),
        new Vector3(0.001, -0.16, 0.008),
        new Vector3(-0.003, -0.11, 0.027),
      ],
      true,
    )
    const runner = new Mesh(new TubeGeometry(loop, 22, 0.0045, 8, true), sling)
    runner.scale.x = 1.85
    runner.castShadow = runner.receiveShadow = true
    const headA = createCamHead(accentA)
    const headB = createCamHead(accentB)
    const binerSpine = new Mesh(new TubeGeometry(bodyCurve, 28, 0.0045, 8, false), metal)
    binerSpine.castShadow = binerSpine.receiveShadow = true
    const gateBody = new Mesh(new CylinderGeometry(0.0038, 0.0042, 0.042, 12), metal)
    gateBody.rotation.z = 0.124
    gateBody.position.set(-0.0025, 0.02, 0)
    gateBody.castShadow = gateBody.receiveShadow = true
    const lock = new Mesh(new CylinderGeometry(0.0062, 0.0065, 0.019, 14), accentA)
    lock.rotation.z = 0.124
    lock.position.set(0.0305, 0.01, 0)
    lock.castShadow = lock.receiveShadow = true
    for (let i = 0; i < MAX; i++) {
      const root = new Group()
      const head = (i & 1 ? headA : headB).clone(true)
      const stemClone = stemMesh.clone()
      const textile = runner.clone()
      const biner = new Group()
      const gate = new Group()
      const gateMesh = gateBody.clone()
      const sleeve = lock.clone()
      biner.add(binerSpine.clone())
      gate.position.set(0.034, -0.018, 0)
      gate.add(gateMesh)
      biner.add(gate, sleeve)
      biner.rotation.y = -0.33 + (i - 2) * 0.07
      root.add(head, stemClone, textile, biner)
      root.visible = false
      this.pool.push({ root, textile, biner, gate, lock: sleeve, timer: 0, clipped: false })
      this.group.add(root)
    }
  }

  update(sites: readonly CamSite[], dt: number, pose?: Pose) {
    const live = this.live.fill(0)
    const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.15) : 0
    const hand = pose && (pose.limbs[0].cam !== null ? pose.limbs[0] : pose.limbs[1])
    const carrying = hand && hand.cam !== null
    const { held } = this
    if (carrying) {
      const side = hand === pose.limbs[0] ? -1 : 1
      const point = scratch.point.lerpVectors(hand.end, hand.tip, 0.78)
      point.y += 0.068
      point.z -= 0.036
      if (held.slot !== hand.cam || !this.side) this.swing = 0
      else if (side !== this.side) {
        this.handOffset.subVectors(held.point, point)
        this.swing = 0.18
      }
      this.seating = 0
      this.side = side
      this.swing = Math.max(0, this.swing - step)
      const blend = ramp(0, 0.18, this.swing)
      held.slot = hand.cam!
      held.point.copy(point).addScaledVector(this.handOffset, blend)
      held.clip.copy(held.point)
      held.clip.x += side * 0.075 * (1 - 2 * blend)
      held.clip.y -= 0.198
      held.clip.z += 0.052
    } else if (held.slot !== -1) {
      this.side = 0
      this.seating += step
      if (this.seating >= 0.24) held.slot = -1
    }
    for (let i = carrying ? -1 : 0; i < sites.length; i++) {
      const s = i < 0 ? held : sites[i]
      if (!Number.isInteger(s.slot) || s.slot < 0 || s.slot >= MAX) continue
      if (!Number.isFinite(s.point.x + s.point.y + s.point.z + s.clip.x + s.clip.y + s.clip.z)) continue
      const item = this.pool[s.slot]
      live[s.slot] = 1
      let { point, clip } = s
      let rotation = s.horizontal ? 0 : Math.PI * 0.5
      if (!carrying && s.slot === held.slot && !s.clipped) {
        const align = ramp(0, 0.14, this.seating)
        const press = ramp(0.04, 0.205, this.seating)
        point = scratch.point.lerpVectors(held.point, s.point, align)
        point.z = mix(held.point.z, s.point.z, press) + 0.036 * align * (1 - align)
        clip = scratch.clip.lerpVectors(held.clip, s.clip, ramp(0.03, 0.24, this.seating))
        if (s.horizontal) rotation = Math.PI * 0.5 * (1 - align)
      }
      scratch.delta.subVectors(clip, point)
      if (scratch.delta.lengthSq() < 1e-7) scratch.delta.set(0, -0.17, 0.15)
      scratch.axisY.copy(scratch.delta).normalize().negate()
      scratch.axisX.copy(RIGHT).addScaledVector(scratch.axisY, -RIGHT.dot(scratch.axisY))
      if (scratch.axisX.lengthSq() < 1e-5)
        scratch.axisX.copy(FORWARD).addScaledVector(scratch.axisY, -FORWARD.dot(scratch.axisY))
      scratch.axisX.normalize()
      scratch.axisZ.crossVectors(scratch.axisX, scratch.axisY).normalize()
      scratch.basis.makeBasis(scratch.axisX, scratch.axisY, scratch.axisZ)
      item.root.quaternion.setFromRotationMatrix(scratch.basis)
      item.root.position.copy(point)
      item.root.children[0].rotation.z = rotation
      scratch.inverse.copy(item.root.quaternion).invert()
      scratch.local.subVectors(clip, point).applyQuaternion(scratch.inverse)
      item.biner.position.copy(scratch.local)
      const d = MathUtils.clamp(scratch.local.length(), 0.16, 0.32)
      item.textile.scale.y = (d - 0.04) / 0.165
      item.root.children[1].scale.y = item.textile.scale.y
      if (s.clipped && !item.clipped) item.timer = 0.18
      item.clipped = s.clipped
      item.timer = Math.max(0, item.timer - step)
      const gateOpen = s.clipped && item.timer > 0 ? MathUtils.smoothstep(item.timer, 0, 0.18) * 0.9 : 0
      item.gate.rotation.z = gateOpen
      item.lock.visible = s.clipped
      item.lock.position.copy(gateBodyCenter).applyQuaternion(item.gate.quaternion).add(item.gate.position)
      item.root.visible = true
    }
    if (!carrying && !live[held.slot]) held.slot = -1
    for (let i = 0; i < MAX; i++)
      if (!live[i]) {
        this.pool[i].root.visible = false
        this.pool[i].clipped = false
      }
  }
}
const gateBodyCenter = new Vector3(-0.003, 0.026, 0)
