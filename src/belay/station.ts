import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { RockHeight } from '../rig'

const silver = 0xcbd0cd, bright = 0xe4e3db, steel = 0x858e90, gunmetal = 0x384047
const tape = 0xd79a39, selvedge = 0xf2cc84
const up = new T.Vector3(0, 1, 0)

/** Fixed station, built in world space and batched into metal and webbing. */
export function station(height: RockHeight, master: T.Vector3) {
  const hardware: T.BufferGeometry[] = [], textile: T.BufferGeometry[] = []
  const group = new T.Group()
  group.name = 'Two-bolt top station'

  function part(g: T.BufferGeometry, tint: number, batch = hardware) {
    const color = new T.Color(tint)
    const rgb = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    batch.push(g.index ? g.toNonIndexed() : g)
  }

  function pin(a: T.Vector3, b: T.Vector3, r: number, tint: number, sides = 12) {
    const axis = b.clone().sub(a), mid = a.clone().lerp(b, .5)
    const g = new T.CylinderGeometry(r, r, axis.length(), sides)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
    part(g.translate(mid.x, mid.y, mid.z), tint)
  }

  // The wide basket passes through the upper eye. Leave a real gap in the
  // forged spine for the gate, locking sleeve and witness band.
  function locker(a: T.Vector3, b: T.Vector3, across: T.Vector3) {
    const along = b.clone().sub(a)
    const side = across.clone().projectOnPlane(along).normalize()
    const at = (u: number, t: number) => a.clone().addScaledVector(along, t).addScaledVector(side, u)
    const curve = new T.CatmullRomCurve3([
      at(.021, .25), at(.019, .09), a, at(-.020, .07), at(-.024, .24),
      at(-.020, .70), at(-.015, .93), b, at(.014, .94), at(.018, .77)
    ])
    part(new T.TubeGeometry(curve, 36, .0055, 9), silver)
    const gate = (t: number) => at(.0225 - .006 * t, t)
    pin(gate(.22), gate(.80), .0048, steel)
    pin(gate(.31), gate(.61), .0074, bright)
    for (const t of [.32, .37, .52, .57]) pin(gate(t), gate(t + .015), .0078, steel)
    pin(gate(.61), gate(.645), .0053, gunmetal)
  }

  // One folded run of flat sewn webbing. Front and back plies pass around
  // the two loaded rails, rather than terminating above the carabiners.
  function sling(a: T.Vector3, b: T.Vector3) {
    const y = b.clone().sub(a).normalize(), length = a.distanceTo(b)
    const z = new T.Vector3(0, 0, 1).projectOnPlane(y).normalize()
    const x = new T.Vector3().crossVectors(y, z)
    const basis = new T.Matrix4().makeBasis(x, y, z)
    function strip(w: number, l: number, side: number, t: number, depth: number, color: number) {
      const g = new T.BoxGeometry(w, l, .002)
      g.translate(side, t, depth).applyMatrix4(basis).translate(a.x, a.y, a.z)
      part(g, color, textile)
    }
    for (const sign of [-1, 1]) {
      strip(.016, length, 0, length / 2, .006 * sign, tape)
      strip(.0013, length, .0066 * sign, length / 2, .0064, selvedge)
      const fold = new T.CylinderGeometry(.0067, .0067, .016, 12, 1, true, 0, Math.PI)
      fold.rotateZ(sign * Math.PI / 2).translate(0, sign > 0 ? length : 0, 0)
      part(fold.applyMatrix4(basis).translate(a.x, a.y, a.z), tape, textile)
    }
    for (let i = 0; i < 5; i++) strip(.011, .002, 0, .023 + .006 * i, .0067, 0x774421)
  }

  const basket = master.clone().add(new T.Vector3(0, .125, -.018))
  for (const sign of [-1, 1]) {
    const x = master.x + sign * .226, y = master.y + .485 + .018 * sign
    const face = new T.Vector3(height(x - .02, y) - height(x + .02, y),
      height(x, y - .02) - height(x, y + .02), .04).normalize()
    const right = new T.Vector3().crossVectors(up, face).normalize()
    const frame = new T.Matrix4().makeBasis(right, new T.Vector3().crossVectors(face, right), face)
      .setPosition(x, y, height(x, y))
    const local = (x: number, y: number, z: number) => new T.Vector3(x, y, z).applyMatrix4(frame)
    const plate = new T.Shape()
    plate.moveTo(-.016, -.002)
    plate.bezierCurveTo(-.016, .023, .016, .023, .016, -.002)
    plate.lineTo(.022, -.037)
    plate.bezierCurveTo(.023, -.067, -.023, -.067, -.022, -.037)
    plate.closePath()
    const eye = new T.Path()
    eye.absellipse(0, -.036, .013, .012, 0, Math.PI * 2, true)
    plate.holes.push(eye)
    const hanger = new T.ExtrudeGeometry(plate, {
      depth: .0035, bevelSize: .0007, bevelThickness: .00065, bevelSegments: 2, curveSegments: 10
    })
    const pos = hanger.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i), bend = Math.max(0, -y - .006)
      pos.setY(i, y + .34 * bend)
      pos.setZ(i, .002 + pos.getZ(i) + .75 * bend)
    }
    hanger.computeVertexNormals()
    part(hanger.applyMatrix4(frame), silver)
    pin(local(0, 0, -.016), local(0, 0, .019), .006, steel)
    pin(local(0, 0, .005), local(0, 0, .008), .012, gunmetal)
    pin(local(0, 0, .008), local(0, 0, .017), .010, bright, 6)
    const clip = local(0, -.026, .026)
    const lower = basket.clone().add(new T.Vector3(sign * .008, .002, sign * .003))
    const rail = clip.clone().addScaledVector(lower.clone().sub(clip).normalize(), .095)
    // Oppose the gates so both baskets remain legible from below.
    locker(clip, rail, face.clone().addScaledVector(up, .7).addScaledVector(right, -sign * .65))
    sling(rail, lower)
  }

  // Fixed belay at the V's master point, with a captive axle and rope slot.
  const at = (x: number, y: number, z: number) => master.clone().add(new T.Vector3(x, y, z))
  locker(basket, at(0, .022, 0), new T.Vector3(1, 0, -.25))
  pin(at(0, .007, -.012), at(0, .007, .012), .020, gunmetal, 18)
  pin(at(0, .009, .012), at(0, .009, .015), .017, steel, 18)
  pin(at(.002, .008, .015), at(.002, .008, .018), .005, bright, 6)
  pin(at(-.014, .001, -.013), at(-.025, .024, -.013), .005, gunmetal)

  function batch(parts: T.BufferGeometry[], name: string, metalness: number, roughness: number) {
    const mat = new T.MeshStandardMaterial({ vertexColors: true, metalness, roughness, side: T.DoubleSide })
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    group.add(mesh)
  }
  batch(hardware, 'Stainless hangers and locking carabiners', .42, .30)
  batch(textile, 'Equalizing sling', 0, .89)
  return group
}
