import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { RockHeight } from '../../../core/rig'

const silver = 0xcbd0cd,
  bright = 0xe4e3db,
  steel = 0x858e90,
  gunmetal = 0x384047
const tape = 0xd79a39,
  selvedge = 0xf2cc84
const up = new T.Vector3(0, 1, 0)

export function lowerStation(height: RockHeight): T.Vector3 {
  const x = -0.49,
    y = -0.64
  return new T.Vector3(x, y, height(x, y) + 0.22)
}

export function finishPitons(height: RockHeight): T.Vector3[] {
  return [-0.875, 0.345].map((x) => {
    const y = 4.61
    const z = Math.max(height(x, y) + 0.12, height(x, y + 0.18) + 0.066)
    return new T.Vector3(x, y, z)
  })
}

export function station(
  height: RockHeight,
  master: T.Vector3,
  pitons: readonly T.Vector3[] = finishPitons(height),
) {
  const hardware: T.BufferGeometry[] = [],
    textile: T.BufferGeometry[] = []
  const group = new T.Group()
  group.name = 'Lower belay and summit pitons'

  function part(g: T.BufferGeometry, tint: number, batch = hardware) {
    const color = new T.Color(tint)
    const rgb = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    batch.push(g.index ? g.toNonIndexed() : g)
  }

  function pin(a: T.Vector3, b: T.Vector3, r: number, tint: number, sides = 12) {
    const axis = b.clone().sub(a),
      mid = a.clone().lerp(b, 0.5)
    const g = new T.CylinderGeometry(r, r, axis.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
    part(g.translate(mid.x, mid.y, mid.z), tint)
  }

  function locker(a: T.Vector3, b: T.Vector3, across: T.Vector3, tint = silver) {
    const along = b.clone().sub(a)
    const side = across.clone().projectOnPlane(along).normalize()
    const at = (u: number, t: number) => a.clone().addScaledVector(along, t).addScaledVector(side, u)
    const curve = new T.CatmullRomCurve3([
      at(0.021, 0.25),
      at(0.019, 0.09),
      a,
      at(-0.02, 0.07),
      at(-0.024, 0.24),
      at(-0.02, 0.7),
      at(-0.015, 0.93),
      b,
      at(0.014, 0.94),
      at(0.018, 0.77),
    ])
    part(new T.TubeGeometry(curve, 36, 0.0055, 9), tint)
    const gate = (t: number) => at(0.0225 - 0.006 * t, t)
    pin(gate(0.22), gate(0.8), 0.0048, steel)
    pin(gate(0.31), gate(0.61), 0.0074, bright)
    for (const t of [0.32, 0.37, 0.52, 0.57]) pin(gate(t), gate(t + 0.015), 0.0078, steel)
    pin(gate(0.61), gate(0.645), 0.0053, gunmetal)
  }

  function sling(a: T.Vector3, b: T.Vector3) {
    const y = b.clone().sub(a).normalize(),
      length = a.distanceTo(b)
    const z = new T.Vector3(0, 0, 1).projectOnPlane(y).normalize()
    const x = new T.Vector3().crossVectors(y, z)
    const basis = new T.Matrix4().makeBasis(x, y, z)
    function strip(w: number, l: number, side: number, t: number, depth: number, color: number) {
      const g = new T.BoxGeometry(w, l, 0.002)
      g.translate(side, t, depth).applyMatrix4(basis).translate(a.x, a.y, a.z)
      part(g, color, textile)
    }
    for (const sign of [-1, 1]) {
      strip(0.016, length, 0, length / 2, 0.006 * sign, tape)
      strip(0.0013, length, 0.0066 * sign, length / 2, 0.0064, selvedge)
      const fold = new T.CylinderGeometry(0.0067, 0.0067, 0.016, 12, 1, true, 0, Math.PI)
      fold.rotateZ((sign * Math.PI) / 2).translate(0, sign > 0 ? length : 0, 0)
      part(fold.applyMatrix4(basis).translate(a.x, a.y, a.z), tape, textile)
    }
    for (let i = 0; i < 5; i++) strip(0.011, 0.002, 0, 0.023 + 0.006 * i, 0.0067, 0x774421)
  }

  const basket = master.clone().add(new T.Vector3(0, 0.125, -0.018))
  for (const sign of [-1, 1]) {
    const x = master.x + sign * 0.226,
      y = master.y + 0.485 + 0.018 * sign
    const face = new T.Vector3(
      height(x - 0.02, y) - height(x + 0.02, y),
      height(x, y - 0.02) - height(x, y + 0.02),
      0.04,
    ).normalize()
    const right = new T.Vector3().crossVectors(up, face).normalize()
    const frame = new T.Matrix4()
      .makeBasis(right, new T.Vector3().crossVectors(face, right), face)
      .setPosition(x, y, height(x, y))
    const local = (x: number, y: number, z: number) => new T.Vector3(x, y, z).applyMatrix4(frame)
    const plate = new T.Shape()
    plate.moveTo(-0.016, -0.002)
    plate.bezierCurveTo(-0.016, 0.023, 0.016, 0.023, 0.016, -0.002)
    plate.lineTo(0.022, -0.037)
    plate.bezierCurveTo(0.023, -0.067, -0.023, -0.067, -0.022, -0.037)
    plate.closePath()
    const eye = new T.Path()
    eye.absellipse(0, -0.036, 0.013, 0.012, 0, Math.PI * 2, true)
    plate.holes.push(eye)
    const hanger = new T.ExtrudeGeometry(plate, {
      depth: 0.0035,
      bevelSize: 0.0007,
      bevelThickness: 0.00065,
      bevelSegments: 2,
      curveSegments: 10,
    })
    const pos = hanger.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i),
        bend = Math.max(0, -y - 0.006)
      pos.setY(i, y + 0.34 * bend)
      pos.setZ(i, 0.002 + pos.getZ(i) + 0.75 * bend)
    }
    hanger.computeVertexNormals()
    part(hanger.applyMatrix4(frame), silver)
    pin(local(0, 0, -0.016), local(0, 0, 0.019), 0.006, steel)
    pin(local(0, 0, 0.005), local(0, 0, 0.008), 0.012, gunmetal)
    pin(local(0, 0, 0.008), local(0, 0, 0.017), 0.01, bright, 6)
    const clip = local(0, -0.026, 0.026)
    const lower = basket.clone().add(new T.Vector3(sign * 0.008, 0.002, sign * 0.003))
    const rail = clip.clone().addScaledVector(lower.clone().sub(clip).normalize(), 0.095)

    locker(
      clip,
      rail,
      face
        .clone()
        .addScaledVector(up, 0.7)
        .addScaledVector(right, -sign * 0.65),
    )
    sling(rail, lower)
  }

  const at = (x: number, y: number, z: number) => master.clone().add(new T.Vector3(x, y, z))
  locker(basket, at(0, 0.022, 0), new T.Vector3(1, 0, -0.25))
  pin(at(0, 0.007, -0.012), at(0, 0.007, 0.012), 0.02, gunmetal, 18)
  pin(at(0, 0.009, 0.012), at(0, 0.009, 0.015), 0.017, steel, 18)
  pin(at(0.002, 0.008, 0.015), at(0.002, 0.008, 0.018), 0.005, bright, 6)
  pin(at(-0.014, 0.001, -0.013), at(-0.025, 0.024, -0.013), 0.005, gunmetal)

  for (const { x, y, z } of pitons) {
    const end = z - 0.046
    const depth = end - height(x, y + 0.18) + 0.034
    const blade = new T.BoxGeometry(0.032, 0.009, depth)
    part(blade.translate(x, y + 0.18, end - depth / 2), gunmetal)
    const eye = new T.TorusGeometry(0.017, 0.005, 10, 26)
    part(eye.translate(x, y + 0.164, end - 0.004), steel)
    const rail = new T.Vector3(x, y + 0.088, z - 0.014)
    sling(rail, new T.Vector3(x, y + 0.147, end - 0.004))
    locker(new T.Vector3(x, y - 0.0115, z), rail, new T.Vector3(Math.sign(x), 0, 0.45), 0xf59921)
  }

  function batch(parts: T.BufferGeometry[], name: string, metalness: number, roughness: number) {
    const mat = new T.MeshStandardMaterial({ vertexColors: true, metalness, roughness, side: T.DoubleSide })
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  batch(hardware, 'Stainless hangers and locking carabiners', 0.42, 0.3)
  batch(textile, 'Equalizing sling', 0, 0.89)
  return group
}
