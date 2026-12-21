import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Pose } from './rig'

const V = T.Vector3
const { sin, cos, PI } = Math
const { clamp } = T.MathUtils
const DOWN = new V(0, -1, 0), UP = new V(0, 1, 0)
const ink = 0x181d23, binding = 0x272e35, ash = 0x606761, copper = 0xc45a2d
const flax = 0xe3c998, silver = 0xc7cdd2, steel = 0x838e99, oxide = 0x424855

// A neutral, mipmapped ripstop weave; dyes and wear are in the vertex colours.
function nylon() {
  const n = 128, data = new Uint8Array(n * n * 4)
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const yarn = ((x >> 1) ^ (y >> 1)) & 1 ? x : y
      const fibre = Math.sin(x * 232.23 + y * 63.43) * 17594.4
      const shade = 229 + 11 * (yarn % 2) + 29 * (fibre - Math.floor(fibre) - .5)
        - (x % 16 === 0 || y % 16 === 0 ? 19 : 0)
      data[i++] = shade
      data[i++] = shade
      data[i++] = shade
      data[i++] = 255
    }
  }
  const map = new T.DataTexture(data, n, n, T.RGBAFormat, T.UnsignedByteType)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    vertexColors: true, map, bumpMap: map, bumpScale: .00012, roughness: .84, side: T.DoubleSide,
  })
}

type Row = [height: number, radius: number, dye: number]

/** Sweep a cut section in the XZ plane. Angles start at the centre back. */
function sweep(rows: Row[], sides: number, tiles: number,
  fit: (angle: number, y: number, r: number, colour: T.Color) => T.Vector3) {
  const xyz = [], uv = [], rgb = [], indices = []
  const c = new T.Color()
  for (let i = 0; i < rows.length; i++) {
    const [y, r, dye] = rows[i]
    for (let j = 0; j <= sides; j++) {
      const p = fit((2 * j / sides - 1) * PI, y, r, c.setHex(dye))
      xyz.push(p.x, p.y, p.z)
      rgb.push(c.r, c.g, c.b)
      uv.push(j / sides * tiles, p.y / .076)
      if (i && j) {
        const k = i * (sides + 1) + j, a = k - sides - 2
        indices.push(a, a + 1, k - 1, k - 1, a + 1, k)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  return g
}

// Merge the small fittings by material once, keeping each moving piece independent.
class Parts {
  private pieces: T.BufferGeometry[] = []

  add(g: T.BufferGeometry, dye?: number) {
    if (dye !== undefined) {
      const c = new T.Color(dye), n = g.attributes.position.count
      const rgb = new T.BufferAttribute(new Float32Array(n * 3), 3)
      for (let i = 0; i < n; i++) rgb.setXYZ(i, c.r, c.g, c.b)
      g.setAttribute('color', rgb)
    }
    this.pieces.push(g)
    return g
  }

  tube(points: T.Vector3[], radius: number, dye: number, closed = false) {
    const path = new T.CatmullRomCurve3(points, closed)
    return this.add(new T.TubeGeometry(path, points.length * 4, radius, 9, closed), dye)
  }

  pin(a: T.Vector3, b: T.Vector3, r: number, colour: number, tip = r) {
    const axis = b.clone().sub(a), middle = a.clone().lerp(b, .5)
    const g = new T.CylinderGeometry(tip, r, axis.length(), 10)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(UP, axis.normalize()))
    return this.add(g.translate(middle.x, middle.y, middle.z), colour)
  }

  box(w: number, h: number, d: number, colour: number) {
    return this.add(new T.BoxGeometry(w, h, d), colour)
  }

  mount(parent: T.Object3D, material: T.Material) {
    const mesh = new T.Mesh(mergeGeometries(this.pieces), material)
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
  }
}

function adjuster(metal: Parts, angle: number, x: number, y: number, z: number, scale: number) {
  const p = (u: number, v: number) => new V(x + cos(angle) * u * scale, y + v * scale, z - sin(angle) * u * scale)
  metal.tube([p(-.02, .01), p(-.018, .015), p(.018, .015), p(.02, .01),
    p(.02, -.01), p(.018, -.015), p(-.018, -.015), p(-.02, -.01)], .0029 * scale, steel, true)
  metal.pin(p(-.003, -.014), p(-.003, .014), .0034 * scale, silver)
}

function band(cloth: Parts, metal: Parts, side = 0) {
  const waist = !side
  const x = waist ? .17 : .098, z = waist ? .135 : .098
  const h = waist ? .075 : .046
  const web = waist ? 0x505a54 : 0x494f52
  // Rounded foam core, bound edges, narrow piping and a raised flat load tape.
  cloth.add(sweep([
    [-.39,-.011,ink], [-.48,-.008,ink], [-.5,-.002,binding], [-.48,.002,binding],
    [-.42,.003,ink], [-.39,.002,copper], [-.35,.002,copper], [-.33,.001,ink],
    [-.24,.001,ash], [-.21,.002,ink], [-.19,.004,binding], [-.15,.004,web],
    [.12,.004,web], [.145,.004,flax], [.165,.004,ash], [.2,.004,binding],
    [.22,.002,ink], [.32,.001,ash], [.37,.002,binding], [.44,.003,ink],
    [.5,0,binding], [.48,-.007,ink], [.39,-.011,ink], [-.39,-.011,ink],
  ], waist ? 64 : 44, waist ? 12 : 8, (a, t, r) => {
    const y = waist ? h * t * (.92 + .08 * cos(a)) - .004 * sin(a) ** 2 : h * t
    const flare = waist ? .003 * (1 - 2 * t) : 0
    return new V((x + r + flare) * sin(a), y, (z + r + flare) * cos(a))
  }))
  const angle = waist ? 2.02 : side * .82
  const scale = waist ? 1 : .76
  const bx = sin(angle) * (x + .009), bz = cos(angle) * (z + .009)
  adjuster(metal, angle, bx, 0, bz, scale)
  cloth.box(.015, .025 * scale, .005, binding).rotateY(angle).translate(bx, 0, bz)
  if (side) {
    const a = side * .34
    cloth.box(.019, .036, .006, copper).rotateY(a).translate(.104 * sin(a), 0, .104 * cos(a))
    cloth.box(.014, .026, .004, binding).rotateY(a).translate(.108 * sin(a), 0, .108 * cos(a))
  }
}

// The pivot coordinates are also interpolation points of the rubber gear rail.
const hooks = [
  new V(.058, .055, .169), new V(.092, .05, .166), new V(.127, .048, .156),
  new V(.159, .05, .142), new V(.186, .056, .119),
]

function waist(root: T.Group, textile: T.Material, alloy: T.Material) {
  const belt = new T.Group(), cloth = new Parts(), metal = new Parts()
  belt.name = 'Waist • padded load tape'
  belt.position.y = .085
  root.add(belt)
  band(cloth, metal)
  cloth.mount(belt, textile)
  metal.mount(belt, alloy)

  const loops = new Parts()
  for (const sign of [-1, 1]) {
    const rail = [new V(.034, .085, .14), ...hooks, new V(.192, .073, .083), new V(.168, .086, .049)]
      .map(v => new V(sign * v.x, v.y, sign < 0 ? v.z * .90 : v.z))
    loops.tube(rail, .0068, ink)
    loops.tube(rail.map(p => p.clone().add(new V(.002 * sign, .003, .005))), .0017, ash)
    for (const a of [.2, .59, 1.22]) {
      const x = (.179 * sin(a)) * sign, z = .145 * cos(a)
      loops.box(.021, .049, .009, binding).rotateY(sign * a).translate(x, .08, z)
      loops.box(.015, .005, .011, copper).rotateY(sign * a).translate(x, .098, z)
    }
  }
  loops.box(.031, .048, .021, binding).translate(0, .085, -.143)
  loops.mount(root, textile)
}

function tieIn(textile: T.Material) {
  const anchor = new T.Group(), cloth = new Parts()
  anchor.name = 'Belay loop • tie-in'
  cloth.tube([new V(0, .004, .01), new V(.02, -.016, .012), new V(.016, -.062, .014),
    new V(0, -.077, .017), new V(-.016, -.062, .014), new V(-.02, -.016, .012)], .008, copper, true)
  cloth.tube([new V(), new V(.016, -.012, -.004), new V(.014, -.029, .005),
    new V(-.01, -.022, .016), new V(-.015, 0, .01), new V(.006, .011, -.002),
    new V(.014, -.005, -.01), new V(-.008, -.022, -.007), new V(-.018, -.014, 0),
    new V(-.009, .009, .002), new V(-.008, .048, -.004)], .0056, 0xd24521)
  cloth.mount(anchor, textile)
  return anchor
}

/** The rear elastics bow over the seat. Front tapes meet at the belay loop.
 * Each strip keeps its vertex and normal buffers for the entire climb. */
class Riser extends T.Mesh<T.PlaneGeometry> {
  private start = new V()
  private finish = new V()
  private centre = new V()
  private tangent = new V()
  private across = new V()
  private normal = new V()
  private out: T.Vector3

  constructor(material: T.Material, private side: number, private back: boolean) {
    super(new T.PlaneGeometry(1, 1, 4, 10), material)
    this.out = new V(back ? side * .33 : 0, 0, back ? 1 : -1)
    this.start.set(side * .097, .065, .119)
    const g = this.geometry
    const c = new T.Color(), colours = []
    for (const attribute of [g.attributes.position, g.attributes.normal]) {
      if (attribute instanceof T.BufferAttribute) attribute.setUsage(T.DynamicDrawUsage)
    }
    for (let i = 0; i <= 10; i++) {
      for (let j = 0; j <= 4; j++) {
        c.setHex(j === 0 || j === 4 ? ink : i === 1 || i === 9 ? copper : j === 2 ? 0x525754 : binding)
        colours.push(c.r, c.g, c.b)
        g.attributes.uv.setXY(i * 5 + j, j / 16, i / 4)
      }
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
    g.boundingSphere = new T.Sphere(new V(), .45)
    this.castShadow = this.receiveShadow = true
  }

  fit(cuff: T.Group, knot: T.Vector3) {
    const { side, back, start, finish, out, tangent, normal, centre, across } = this
    if (!back) start.set(0, -.075, .016).add(knot)
    finish.set(side * (back ? .035 : -.025), .007, back ? .098 : -.098)
      .applyQuaternion(cuff.quaternion).add(cuff.position)
    const bow = back ? .032 : .021
    const { position, normal: normals } = this.geometry.attributes
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      centre.lerpVectors(start, finish, t).addScaledVector(out, bow * 4 * t * (1 - t))
      tangent.subVectors(finish, start).addScaledVector(out, bow * 4 * (1 - 2 * t)).normalize()
      across.crossVectors(out, tangent).normalize()
      normal.crossVectors(tangent, across)
      for (let j = 0; j <= 4; j++) {
        const d = (j - 2) * (back ? .004 : .0055), k = i * 5 + j
        position.setXYZ(k, centre.x + d * across.x, centre.y + d * across.y, centre.z + d * across.z)
        normals.setXYZ(k, normal.x, normal.y, normal.z)
      }
    }
    position.needsUpdate = normals.needsUpdate = true
  }
}

// A forged offset D, open between nose and hinge; the gate actually spans the gap.
function carabiner(metal: Parts, y: number, angle: number, flip: number, gate: number, lower: boolean) {
  const p = (x: number, h: number, z = 0) =>
    new V(x * flip, y + (lower ? -h : h), z).applyAxisAngle(UP, angle)
  const nose = p(.022, -.019), hinge = p(.014, -.065)
  const spine = metal.tube([nose, p(.021, -.005), p(.015, .004), p(0, .011), p(-.013, .009),
    p(-.021, -.002), p(-.021, -.034), p(-.016, -.065), p(-.009, -.077),
    p(.003, -.08), p(.013, -.076), hinge], .005, lower ? silver : 0xaab5c2)
  // Dark recess on each cheek of the forged spine, leaving bright outer ribs.
  const { position, normal, uv, color } = spine.attributes
  for (let j = 0; j < normal.count; j++) {
    const face = normal.getX(j) * sin(angle) + normal.getZ(j) * cos(angle)
    const run = T.MathUtils.smoothstep(Math.abs(uv.getX(j) - .575), .135, .235)
    const groove = face ** 10 * (1 - run)
    const k = 1 - groove * .72
    position.setX(j, position.getX(j) - .0012 * groove * face * sin(angle))
    position.setZ(j, position.getZ(j) - .0012 * groove * face * cos(angle))
    color.setXYZ(j, color.getX(j) * k, color.getY(j) * k, color.getZ(j) * k)
  }
  const crook = p(lower ? .015 : .019, -.043)
  metal.pin(hinge, crook, .0055, gate, .0041)
  metal.pin(crook, nose, .0041, gate, .0052)
  metal.pin(crook.clone().lerp(nose, .91), nose, .0054, oxide)
  metal.pin(nose, p(.022, -.014), .0056, silver)
  metal.pin(p(.014, -.065, -.006), p(.014, -.065, .006), .0028, oxide)
  metal.pin(p(.014, -.065, -.0062), p(.014, -.065, .0062), .0016, silver)
}

function quickdraw(root: T.Group, i: number, textile: T.Material, alloy: T.Material) {
  const gate = [0xc76828, 0x4d8eac, 0xe8b93c, 0xbb4730, 0x789a93][i]
  const tape = [0x885335, 0x334554, 0x46484b, 0x753329, 0x344749][i]
  const upper = [1.19, 1.38, 1.26, 1.67, 1.53][i], lower = [1.42, .24, 1.03, -.13, 1.52][i]
  const reach = [.264, .303, .324, .278, .299][i], flip = i % 2 ? -1 : 1
  const top = -.08, bottom = .095 - reach
  const metal = new Parts(), cloth = new Parts()
  carabiner(metal, 0, upper, -1, gate, false)
  carabiner(metal, bottom - .08, lower, -flip, gate, true)
  // Padded eyes taper into a flat, twisted dogbone with paired bar tacks.
  cloth.add(sweep([
    [bottom-.01,.001,ink], [bottom-.008,.009,ink], [bottom+.006,.01,binding],
    [bottom+.012,.009,binding], [bottom+.014,.009,gate], [bottom+.018,.009,gate],
    [bottom+.02,.009,ink], [bottom+.024,.009,tape], [bottom+.027,.01,ash],
    [bottom+.03,.01,tape], [(top+bottom)/2,.011,tape], [top-.031,.01,tape],
    [top-.029,.01,ash], [top-.026,.009,tape], [top-.022,.009,ink],
    [top-.02,.009,gate], [top-.017,.009,gate], [top-.014,.008,binding],
    [top+.006,.008,tape], [top+.009,.001,ink],
  ], 12, 1, (a, h, r, c) => {
    const t = clamp((h - bottom) / (top - bottom), 0, 1)
    const depth = .003 + .005 * (1 - T.MathUtils.smoothstep(Math.min(h - bottom, top - h), .003, .02))
    if (Math.abs(sin(a)) > .85) c.multiplyScalar(.54)
    const bow = flip * .002 * sin(t * PI)
    return new V(r * sin(a) + bow, h, depth * cos(a)).applyAxisAngle(UP, lower * (1 - t) + upper * t)
  }))
  metal.mount(root, alloy)
  cloth.mount(root, textile)
}

function chalkBag(root: T.Group, textile: T.Material, alloy: T.Material) {
  const cloth = new Parts(), metal = new Parts(), dust = new T.Color(0xe9e5d9)
  const pouch = new T.Group()
  pouch.position.z = .074
  root.add(pouch)
  // The back of the rim sits higher against the waist. Return down the inside
  // to a recessed lining, shading the cavity even when the sun is overhead.
  function cut(a: number, y: number, radius: number, c?: T.Color) {
    const fold = sin(8 * a + y * 25) + .6 * cos(13 * a - y * 31)
    const rim = T.MathUtils.smoothstep(y, -.115, -.01)
    const r = radius * (1 + (.036 - rim * .029) * fold + .018 * sin(5 * a + y * 59))
    const height = y - rim * (.013 * cos(a) + .006 * sin(a)) + (.002 - .0014 * rim) * fold * radius / .067
    if (c && radius > .057) {
      const streak = .47 + .26 * sin(a * 3 + y * 27) + .18 * cos(a * 11 - y * 33) + .09 * sin(23 * a + y * 153)
      c.multiplyScalar(.8 + .14 * fold).lerp(dust, streak ** 3 * (.19 + rim * .3))
    }
    return new V(r * sin(a), height, r * cos(a))
  }
  cloth.add(sweep([
    [-.168,0,ink], [-.168,.036,binding], [-.163,.051,binding], [-.152,.059,0x42454b],
    [-.145,.061,ink], [-.142,.062,ash], [-.14,.062,0x534f4d], [-.127,.064,0x858077],
    [-.104,.067,0x99938b], [-.081,.066,0x77746f], [-.065,.067,0x928f87],
    [-.052,.063,0x827e75], [-.045,.061,0x736e6b], [-.04,.059,binding],
    [-.034,.061,0xa4a095], [-.024,.065,0xada99e], [-.017,.065,0x74757b],
    [-.014,.066,ink], [-.01,.068,0x485463], [-.004,.068,0x78808b], [.001,.064,0xd5d1c7],
    [.001,.06,0xbfc0bc], [-.004,.056,0x6f7a88], [-.014,.054,0x394253],
    [-.029,.052,0x242c38], [-.06,.047,0x131823], [-.118,.04,ink], [-.124,0,0x484850],
  ], 64, 5, cut))
  const cord = Array.from({ length: 48 }, (_, i) => cut(i * PI / 24, -.04, .061))
  cloth.tube(cord, .0028, ink, true)
  for (const a of [-.32, 1.46]) {
    cloth.tube([-.142, -.127, -.104, -.081, -.065, -.052, -.04].map((h, i) =>
      cut(a, h, [.062, .064, .067, .066, .067, .063, .061][i])), .0021, binding)
  }
  const eye = cut(.86, -.04, .062), lock = new V(.069, -.068, .057)
  metal.pin(eye, cut(.86, -.04, .067), .006, steel)
  cloth.tube([eye, new V(.06, -.052, .054), lock, new V(.072, -.092, .055),
    new V(.079, -.106, .05), new V(.084, -.095, .049), lock.clone().addScalar(.003), eye], .002, copper)
  cloth.pin(new V(.064, -.069, .062), new V(.075, -.068, .051), .007, ink)
  cloth.box(.027, .02, .003, 0x64412c).rotateY(.39).translate(.026, -.092, .062)
  cloth.box(.019, .004, .004, flax).rotateY(.39).translate(.026, -.091, .063)
  for (const s of [-1, 1]) {
    cloth.box(.018, .042, .024, binding).translate(.023 * s, -.011, -.071)
    metal.pin(new V(.023 * s, .003, -.064), new V(.023 * s, .003, -.059), .0042, steel)
  }
  cloth.mount(pouch, textile)
  metal.mount(pouch, alloy)
}

class Hanger extends T.Group {
  private vx = 0
  private vz = 0

  constructor(anchor: T.Vector3, private spread: number, private frequency: number) {
    super()
    this.position.copy(anchor)
    this.rotation.order = 'ZXY'
  }

  sway(drive: T.Vector3, time: number, dt: number, clearance: number) {
    const { rotation, spread, frequency } = this
    const rocking = .01 * sin(time * 2 + spread * 28)
    const roll = spread + drive.x + rocking
    const pitch = -drive.z - .053 - rocking
    if (!dt) {
      this.vx = this.vz = 0
      rotation.z = roll
      rotation.x = pitch
    } else {
      const decay = Math.exp(-4.7 * dt), spring = frequency * frequency * dt
      this.vx = decay * this.vx + spring * (pitch - rotation.x)
      this.vz = decay * this.vz + spring * (roll - rotation.z)
      rotation.x += dt * this.vx
      rotation.z += dt * this.vz
    }
    rotation.x = clamp(rotation.x, -.48, -clearance)
    rotation.z = clamp(rotation.z, -.41, .41)
    rotation.y = .22 * (rotation.z - spread) + rocking
  }
}

export class Rack {
  readonly group = new T.Group()
  private knot: T.Group
  private cuffs: T.Group[] = []
  private straps: Riser[] = []
  private draws: Hanger[] = []
  private bag = new Hanger(new V(-.055, .09, .134), -.025, 8)
  private inverse = new T.Quaternion()
  private axis = new V()
  private last = new V()
  private velocity = new V()
  private delta = new V()
  private drive = new V()
  private started = false

  constructor() {
    const textile = nylon()
    const alloy = new T.MeshStandardMaterial({
      vertexColors: true, metalness: .89, roughness: .185, envMapIntensity: 1.12,
    })
    this.group.name = 'rack'
    waist(this.group, textile, alloy)
    this.knot = tieIn(textile)
    this.bag.name = 'Chalk bag • waxed canvas'
    this.group.add(this.knot, this.bag)
    chalkBag(this.bag, textile, alloy)
    for (const sign of [-1, 1]) {
      const cuff = new T.Group(), cloth = new Parts(), metal = new Parts()
      cuff.name = sign < 0 ? 'Left thigh' : 'Right thigh'
      band(cloth, metal, sign)
      cloth.mount(cuff, textile)
      metal.mount(cuff, alloy)
      this.cuffs.push(cuff)
      this.straps.push(new Riser(textile, sign, true), new Riser(textile, sign, false))
    }
    for (let i = 0; i < hooks.length; i++) {
      const hanger = new Hanger(hooks[i], (i - 2) * .032, [8.6, 7.5, 7.1, 8.2, 7.7][i])
      hanger.name = `Draw ${i + 1}`
      quickdraw(hanger, i, textile, alloy)
      this.draws.push(hanger)
    }
    this.group.add(...this.cuffs, ...this.straps, ...this.draws)
  }

  update(p: Pose, time: number, dt: number) {
    const { group, inverse, axis, knot, drive, delta, last, velocity } = this
    group.position.copy(p.pelvis)
    group.quaternion.copy(p.pelvisQ)
    inverse.copy(p.pelvisQ).invert()
    knot.position.subVectors(p.tie, p.pelvis).applyQuaternion(inverse)
    for (let i = 0; i < 2; i++) {
      const leg = p.limbs[2 + i], cuff = this.cuffs[i]
      axis.subVectors(leg.bend, leg.root).normalize().applyQuaternion(inverse)
      cuff.position.subVectors(leg.root, p.pelvis).applyQuaternion(inverse).addScaledVector(axis, .135)
      cuff.quaternion.setFromUnitVectors(DOWN, axis)
      this.straps[i * 2].fit(cuff, knot.position)
      this.straps[i * 2 + 1].fit(cuff, knot.position)
    }
    // Gravity and hip acceleration in the moving belt frame. Reset on a restart,
    // and keep the draw spines outside the right leg when that knee rises.
    const step = this.started && dt > .001 && dt < .25 && last.distanceToSquared(p.pelvis) < .25 ? dt : 0
    drive.copy(DOWN)
    if (step) {
      delta.subVectors(p.pelvis, last).multiplyScalar(1 / step)
      velocity.sub(delta).multiplyScalar(1 / (step * 9.81)).clampLength(0, .35)
      drive.add(velocity)
      velocity.copy(delta)
    } else velocity.set(0, 0, 0)
    this.started = true
    last.copy(p.pelvis)
    drive.applyQuaternion(inverse)
    const clearance = clamp(.045 + axis.z * .62, .025, .32)
    for (let i = 0; i < this.draws.length; i++) this.draws[i].sway(drive, time, step, clearance)
    this.bag.sway(drive, time, step, -.035)
  }
}
