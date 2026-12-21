import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Pose } from './core/rig'

const V = T.Vector3
const { sin, cos, PI } = Math
const { clamp } = T.MathUtils
const DOWN = new V(0, -1, 0),
  UP = new V(0, 1, 0)
const ink = 0x181d23,
  binding = 0x272e35,
  ash = 0x606761,
  copper = 0xc45a2d
const flax = 0xe3c998,
  silver = 0xc7cdd2,
  steel = 0x838e99,
  oxide = 0x424855

// A neutral, mipmapped ripstop weave; dyes and wear are in the vertex colours.
function nylon() {
  const n = 128,
    data = new Uint8Array(n * n * 4)
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const yarn = ((x >> 1) ^ (y >> 1)) & 1 ? x : y
      const fibre = Math.sin(x * 232.23 + y * 63.43) * 17594.4
      const shade =
        229 +
        11 * (yarn % 2) +
        29 * (fibre - Math.floor(fibre) - 0.5) -
        (x % 16 === 0 || y % 16 === 0 ? 19 : 0)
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
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.00012,
    roughness: 0.84,
    side: T.DoubleSide,
  })
}

type Row = [height: number, radius: number, dye: number]

/** Sweep a cut section in the XZ plane. Angles start at the centre back. */
function sweep(
  rows: Row[],
  sides: number,
  tiles: number,
  fit: (angle: number, y: number, r: number, colour: T.Color) => T.Vector3,
) {
  const xyz = [],
    uv = [],
    rgb = [],
    indices = []
  const c = new T.Color()
  for (let i = 0; i < rows.length; i++) {
    const [y, r, dye] = rows[i]
    for (let j = 0; j <= sides; j++) {
      const p = fit(((2 * j) / sides - 1) * PI, y, r, c.setHex(dye))
      xyz.push(p.x, p.y, p.z)
      rgb.push(c.r, c.g, c.b)
      uv.push((j / sides) * tiles, p.y / 0.076)
      if (i && j) {
        const k = i * (sides + 1) + j,
          a = k - sides - 2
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
      const c = new T.Color(dye),
        n = g.attributes.position.count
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
    const axis = b.clone().sub(a),
      middle = a.clone().lerp(b, 0.5)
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
  const p = (u: number, v: number) =>
    new V(x + cos(angle) * u * scale, y + v * scale, z - sin(angle) * u * scale)
  metal.tube(
    [
      p(-0.02, 0.01),
      p(-0.018, 0.015),
      p(0.018, 0.015),
      p(0.02, 0.01),
      p(0.02, -0.01),
      p(0.018, -0.015),
      p(-0.018, -0.015),
      p(-0.02, -0.01),
    ],
    0.0029 * scale,
    steel,
    true,
  )
  metal.pin(p(-0.003, -0.014), p(-0.003, 0.014), 0.0034 * scale, silver)
}

function band(cloth: Parts, metal: Parts, side = 0) {
  const waist = !side
  const x = waist ? 0.17 : 0.098,
    z = waist ? 0.135 : 0.098
  const h = waist ? 0.075 : 0.046
  const web = waist ? 0x505a54 : 0x494f52
  // Rounded foam core, bound edges, narrow piping and a raised flat load tape.
  cloth.add(
    sweep(
      [
        [-0.39, -0.011, ink],
        [-0.48, -0.008, ink],
        [-0.5, -0.002, binding],
        [-0.48, 0.002, binding],
        [-0.42, 0.003, ink],
        [-0.39, 0.002, copper],
        [-0.35, 0.002, copper],
        [-0.33, 0.001, ink],
        [-0.24, 0.001, ash],
        [-0.21, 0.002, ink],
        [-0.19, 0.004, binding],
        [-0.15, 0.004, web],
        [0.12, 0.004, web],
        [0.145, 0.004, flax],
        [0.165, 0.004, ash],
        [0.2, 0.004, binding],
        [0.22, 0.002, ink],
        [0.32, 0.001, ash],
        [0.37, 0.002, binding],
        [0.44, 0.003, ink],
        [0.5, 0, binding],
        [0.48, -0.007, ink],
        [0.39, -0.011, ink],
        [-0.39, -0.011, ink],
      ],
      waist ? 64 : 44,
      waist ? 12 : 8,
      (a, t, r) => {
        const y = waist ? h * t * (0.92 + 0.08 * cos(a)) - 0.004 * sin(a) ** 2 : h * t
        const flare = waist ? 0.003 * (1 - 2 * t) : 0
        return new V((x + r + flare) * sin(a), y, (z + r + flare) * cos(a))
      },
    ),
  )
  const angle = waist ? 2.02 : side * 0.82
  const scale = waist ? 1 : 0.76
  const bx = sin(angle) * (x + 0.009),
    bz = cos(angle) * (z + 0.009)
  adjuster(metal, angle, bx, 0, bz, scale)
  cloth
    .box(0.015, 0.025 * scale, 0.005, binding)
    .rotateY(angle)
    .translate(bx, 0, bz)
  if (side) {
    const a = side * 0.34
    cloth
      .box(0.019, 0.036, 0.006, copper)
      .rotateY(a)
      .translate(0.104 * sin(a), 0, 0.104 * cos(a))
    cloth
      .box(0.014, 0.026, 0.004, binding)
      .rotateY(a)
      .translate(0.108 * sin(a), 0, 0.108 * cos(a))
  }
}

// The pivot coordinates are also interpolation points of the rubber gear rail.
const hooks = [
  new V(0.058, 0.055, 0.169),
  new V(0.092, 0.05, 0.166),
  new V(0.127, 0.048, 0.156),
  new V(0.159, 0.05, 0.142),
  new V(0.186, 0.056, 0.119),
]

function waist(root: T.Group, textile: T.Material, alloy: T.Material) {
  const belt = new T.Group(),
    cloth = new Parts(),
    metal = new Parts()
  belt.name = 'Waist • padded load tape'
  belt.position.y = 0.085
  root.add(belt)
  band(cloth, metal)
  cloth.mount(belt, textile)
  metal.mount(belt, alloy)

  const loops = new Parts()
  for (const sign of [-1, 1]) {
    const rail = [
      new V(0.034, 0.085, 0.14),
      ...hooks,
      new V(0.192, 0.073, 0.083),
      new V(0.168, 0.086, 0.049),
    ].map((v) => new V(sign * v.x, v.y, sign < 0 ? v.z * 0.9 : v.z))
    loops.tube(rail, 0.0068, ink)
    loops.tube(
      rail.map((p) => p.clone().add(new V(0.002 * sign, 0.003, 0.005))),
      0.0017,
      ash,
    )
    for (const a of [0.2, 0.59, 1.22]) {
      const x = 0.179 * sin(a) * sign,
        z = 0.145 * cos(a)
      loops
        .box(0.021, 0.049, 0.009, binding)
        .rotateY(sign * a)
        .translate(x, 0.08, z)
      loops
        .box(0.015, 0.005, 0.011, copper)
        .rotateY(sign * a)
        .translate(x, 0.098, z)
    }
  }
  loops.box(0.031, 0.048, 0.021, binding).translate(0, 0.085, -0.143)
  loops.mount(root, textile)
}

function tieIn(textile: T.Material) {
  const anchor = new T.Group(),
    cloth = new Parts()
  anchor.name = 'Belay loop • tie-in'
  cloth.tube(
    [
      new V(0, 0.004, 0.01),
      new V(0.02, -0.016, 0.012),
      new V(0.016, -0.062, 0.014),
      new V(0, -0.077, 0.017),
      new V(-0.016, -0.062, 0.014),
      new V(-0.02, -0.016, 0.012),
    ],
    0.008,
    copper,
    true,
  )
  cloth.tube(
    [
      new V(),
      new V(0.016, -0.012, -0.004),
      new V(0.014, -0.029, 0.005),
      new V(-0.01, -0.022, 0.016),
      new V(-0.015, 0, 0.01),
      new V(0.006, 0.011, -0.002),
      new V(0.014, -0.005, -0.01),
      new V(-0.008, -0.022, -0.007),
      new V(-0.018, -0.014, 0),
      new V(-0.009, 0.009, 0.002),
      new V(-0.008, 0.048, -0.004),
    ],
    0.0056,
    0xd24521,
  )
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

  constructor(
    material: T.Material,
    private side: number,
    private back: boolean,
  ) {
    super(new T.PlaneGeometry(1, 1, 4, 10), material)
    this.out = new V(back ? side * 0.33 : 0, 0, back ? 1 : -1)
    this.start.set(side * 0.097, 0.065, 0.119)
    const g = this.geometry
    const c = new T.Color(),
      colours = []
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
    g.boundingSphere = new T.Sphere(new V(), 0.45)
    this.castShadow = this.receiveShadow = true
  }

  fit(cuff: T.Group, knot: T.Vector3) {
    const { side, back, start, finish, out, tangent, normal, centre, across } = this
    if (!back) start.set(0, -0.075, 0.016).add(knot)
    finish
      .set(side * (back ? 0.035 : -0.025), 0.007, back ? 0.098 : -0.098)
      .applyQuaternion(cuff.quaternion)
      .add(cuff.position)
    const bow = back ? 0.032 : 0.021
    const { position, normal: normals } = this.geometry.attributes
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      centre.lerpVectors(start, finish, t).addScaledVector(out, bow * 4 * t * (1 - t))
      tangent
        .subVectors(finish, start)
        .addScaledVector(out, bow * 4 * (1 - 2 * t))
        .normalize()
      across.crossVectors(out, tangent).normalize()
      normal.crossVectors(tangent, across)
      for (let j = 0; j <= 4; j++) {
        const d = (j - 2) * (back ? 0.004 : 0.0055),
          k = i * 5 + j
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
  const nose = p(0.022, -0.019),
    hinge = p(0.014, -0.065)
  const spine = metal.tube(
    [
      nose,
      p(0.021, -0.005),
      p(0.015, 0.004),
      p(0, 0.011),
      p(-0.013, 0.009),
      p(-0.021, -0.002),
      p(-0.021, -0.034),
      p(-0.016, -0.065),
      p(-0.009, -0.077),
      p(0.003, -0.08),
      p(0.013, -0.076),
      hinge,
    ],
    0.005,
    lower ? silver : 0xaab5c2,
  )
  // Dark recess on each cheek of the forged spine, leaving bright outer ribs.
  const { position, normal, uv, color } = spine.attributes
  for (let j = 0; j < normal.count; j++) {
    const face = normal.getX(j) * sin(angle) + normal.getZ(j) * cos(angle)
    const run = T.MathUtils.smoothstep(Math.abs(uv.getX(j) - 0.575), 0.135, 0.235)
    const groove = face ** 10 * (1 - run)
    const k = 1 - groove * 0.72
    position.setX(j, position.getX(j) - 0.0012 * groove * face * sin(angle))
    position.setZ(j, position.getZ(j) - 0.0012 * groove * face * cos(angle))
    color.setXYZ(j, color.getX(j) * k, color.getY(j) * k, color.getZ(j) * k)
  }
  const crook = p(lower ? 0.015 : 0.019, -0.043)
  metal.pin(hinge, crook, 0.0055, gate, 0.0041)
  metal.pin(crook, nose, 0.0041, gate, 0.0052)
  metal.pin(crook.clone().lerp(nose, 0.91), nose, 0.0054, oxide)
  metal.pin(nose, p(0.022, -0.014), 0.0056, silver)
  metal.pin(p(0.014, -0.065, -0.006), p(0.014, -0.065, 0.006), 0.0028, oxide)
  metal.pin(p(0.014, -0.065, -0.0062), p(0.014, -0.065, 0.0062), 0.0016, silver)
}

function quickdraw(root: T.Group, i: number, textile: T.Material, alloy: T.Material) {
  const gate = [0xc76828, 0x4d8eac, 0xe8b93c, 0xbb4730, 0x789a93][i]
  const tape = [0x885335, 0x334554, 0x46484b, 0x753329, 0x344749][i]
  const upper = [1.19, 1.38, 1.26, 1.67, 1.53][i],
    lower = [1.42, 0.24, 1.03, -0.13, 1.52][i]
  const reach = [0.264, 0.303, 0.324, 0.278, 0.299][i],
    flip = i % 2 ? -1 : 1
  const top = -0.08,
    bottom = 0.095 - reach
  const metal = new Parts(),
    cloth = new Parts()
  carabiner(metal, 0, upper, -1, gate, false)
  carabiner(metal, bottom - 0.08, lower, -flip, gate, true)
  // Padded eyes taper into a flat, twisted dogbone with paired bar tacks.
  cloth.add(
    sweep(
      [
        [bottom - 0.01, 0.001, ink],
        [bottom - 0.008, 0.009, ink],
        [bottom + 0.006, 0.01, binding],
        [bottom + 0.012, 0.009, binding],
        [bottom + 0.014, 0.009, gate],
        [bottom + 0.018, 0.009, gate],
        [bottom + 0.02, 0.009, ink],
        [bottom + 0.024, 0.009, tape],
        [bottom + 0.027, 0.01, ash],
        [bottom + 0.03, 0.01, tape],
        [(top + bottom) / 2, 0.011, tape],
        [top - 0.031, 0.01, tape],
        [top - 0.029, 0.01, ash],
        [top - 0.026, 0.009, tape],
        [top - 0.022, 0.009, ink],
        [top - 0.02, 0.009, gate],
        [top - 0.017, 0.009, gate],
        [top - 0.014, 0.008, binding],
        [top + 0.006, 0.008, tape],
        [top + 0.009, 0.001, ink],
      ],
      12,
      1,
      (a, h, r, c) => {
        const t = clamp((h - bottom) / (top - bottom), 0, 1)
        const depth = 0.003 + 0.005 * (1 - T.MathUtils.smoothstep(Math.min(h - bottom, top - h), 0.003, 0.02))
        if (Math.abs(sin(a)) > 0.85) c.multiplyScalar(0.54)
        const bow = flip * 0.002 * sin(t * PI)
        return new V(r * sin(a) + bow, h, depth * cos(a)).applyAxisAngle(UP, lower * (1 - t) + upper * t)
      },
    ),
  )
  metal.mount(root, alloy)
  cloth.mount(root, textile)
}

function chalkBag(root: T.Group, textile: T.Material, alloy: T.Material) {
  const cloth = new Parts(),
    metal = new Parts(),
    dust = new T.Color(0xe9e5d9)
  const pouch = new T.Group()
  pouch.position.z = 0.074
  root.add(pouch)
  // The back of the rim sits higher against the waist. Return down the inside
  // to a recessed lining, shading the cavity even when the sun is overhead.
  function cut(a: number, y: number, radius: number, c?: T.Color) {
    const fold = sin(8 * a + y * 25) + 0.6 * cos(13 * a - y * 31)
    const rim = T.MathUtils.smoothstep(y, -0.115, -0.01)
    const r = radius * (1 + (0.036 - rim * 0.029) * fold + 0.018 * sin(5 * a + y * 59))
    const height =
      y - rim * (0.013 * cos(a) + 0.006 * sin(a)) + ((0.002 - 0.0014 * rim) * fold * radius) / 0.067
    if (c && radius > 0.057) {
      const streak =
        0.47 + 0.26 * sin(a * 3 + y * 27) + 0.18 * cos(a * 11 - y * 33) + 0.09 * sin(23 * a + y * 153)
      c.multiplyScalar(0.8 + 0.14 * fold).lerp(dust, streak ** 3 * (0.19 + rim * 0.3))
    }
    return new V(r * sin(a), height, r * cos(a))
  }
  cloth.add(
    sweep(
      [
        [-0.168, 0, ink],
        [-0.168, 0.036, binding],
        [-0.163, 0.051, binding],
        [-0.152, 0.059, 0x42454b],
        [-0.145, 0.061, ink],
        [-0.142, 0.062, ash],
        [-0.14, 0.062, 0x534f4d],
        [-0.127, 0.064, 0x858077],
        [-0.104, 0.067, 0x99938b],
        [-0.081, 0.066, 0x77746f],
        [-0.065, 0.067, 0x928f87],
        [-0.052, 0.063, 0x827e75],
        [-0.045, 0.061, 0x736e6b],
        [-0.04, 0.059, binding],
        [-0.034, 0.061, 0xa4a095],
        [-0.024, 0.065, 0xada99e],
        [-0.017, 0.065, 0x74757b],
        [-0.014, 0.066, ink],
        [-0.01, 0.068, 0x485463],
        [-0.004, 0.068, 0x78808b],
        [0.001, 0.064, 0xd5d1c7],
        [0.001, 0.06, 0xbfc0bc],
        [-0.004, 0.056, 0x6f7a88],
        [-0.014, 0.054, 0x394253],
        [-0.029, 0.052, 0x242c38],
        [-0.06, 0.047, 0x131823],
        [-0.118, 0.04, ink],
        [-0.124, 0, 0x484850],
      ],
      64,
      5,
      cut,
    ),
  )
  const cord = Array.from({ length: 48 }, (_, i) => cut((i * PI) / 24, -0.04, 0.061))
  cloth.tube(cord, 0.0028, ink, true)
  for (const a of [-0.32, 1.46]) {
    cloth.tube(
      [-0.142, -0.127, -0.104, -0.081, -0.065, -0.052, -0.04].map((h, i) =>
        cut(a, h, [0.062, 0.064, 0.067, 0.066, 0.067, 0.063, 0.061][i]),
      ),
      0.0021,
      binding,
    )
  }
  const eye = cut(0.86, -0.04, 0.062),
    lock = new V(0.069, -0.068, 0.057)
  metal.pin(eye, cut(0.86, -0.04, 0.067), 0.006, steel)
  cloth.tube(
    [
      eye,
      new V(0.06, -0.052, 0.054),
      lock,
      new V(0.072, -0.092, 0.055),
      new V(0.079, -0.106, 0.05),
      new V(0.084, -0.095, 0.049),
      lock.clone().addScalar(0.003),
      eye,
    ],
    0.002,
    copper,
  )
  cloth.pin(new V(0.064, -0.069, 0.062), new V(0.075, -0.068, 0.051), 0.007, ink)
  cloth.box(0.027, 0.02, 0.003, 0x64412c).rotateY(0.39).translate(0.026, -0.092, 0.062)
  cloth.box(0.019, 0.004, 0.004, flax).rotateY(0.39).translate(0.026, -0.091, 0.063)
  for (const s of [-1, 1]) {
    cloth.box(0.018, 0.042, 0.024, binding).translate(0.023 * s, -0.011, -0.071)
    metal.pin(new V(0.023 * s, 0.003, -0.064), new V(0.023 * s, 0.003, -0.059), 0.0042, steel)
  }
  cloth.mount(pouch, textile)
  metal.mount(pouch, alloy)
}

class Hanger extends T.Group {
  private vx = 0
  private vz = 0

  constructor(
    anchor: T.Vector3,
    private spread: number,
    private frequency: number,
  ) {
    super()
    this.position.copy(anchor)
    this.rotation.order = 'ZXY'
  }

  sway(drive: T.Vector3, time: number, dt: number, clearance: number) {
    const { rotation, spread, frequency } = this
    const rocking = 0.01 * sin(time * 2 + spread * 28)
    const roll = spread + drive.x + rocking
    const pitch = -drive.z - 0.053 - rocking
    if (!dt) {
      this.vx = this.vz = 0
      rotation.z = roll
      rotation.x = pitch
    } else {
      const decay = Math.exp(-4.7 * dt),
        spring = frequency * frequency * dt
      this.vx = decay * this.vx + spring * (pitch - rotation.x)
      this.vz = decay * this.vz + spring * (roll - rotation.z)
      rotation.x += dt * this.vx
      rotation.z += dt * this.vz
    }
    rotation.x = clamp(rotation.x, -0.48, -clearance)
    rotation.z = clamp(rotation.z, -0.41, 0.41)
    rotation.y = 0.22 * (rotation.z - spread) + rocking
  }
}

export class Rack {
  readonly group = new T.Group()
  private knot: T.Group
  private cuffs: T.Group[] = []
  private straps: Riser[] = []
  private draws: Hanger[] = []
  private bag = new Hanger(new V(-0.055, 0.09, 0.134), -0.025, 8)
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
      vertexColors: true,
      metalness: 0.89,
      roughness: 0.185,
      envMapIntensity: 1.12,
    })
    this.group.name = 'rack'
    waist(this.group, textile, alloy)
    this.knot = tieIn(textile)
    this.bag.name = 'Chalk bag • waxed canvas'
    this.group.add(this.knot, this.bag)
    chalkBag(this.bag, textile, alloy)
    for (const sign of [-1, 1]) {
      const cuff = new T.Group(),
        cloth = new Parts(),
        metal = new Parts()
      cuff.name = sign < 0 ? 'Left thigh' : 'Right thigh'
      band(cloth, metal, sign)
      cloth.mount(cuff, textile)
      metal.mount(cuff, alloy)
      this.cuffs.push(cuff)
      this.straps.push(new Riser(textile, sign, true), new Riser(textile, sign, false))
    }
    for (let i = 0; i < hooks.length; i++) {
      const hanger = new Hanger(hooks[i], (i - 2) * 0.032, [8.6, 7.5, 7.1, 8.2, 7.7][i])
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
      const leg = p.limbs[2 + i],
        cuff = this.cuffs[i]
      axis.subVectors(leg.bend, leg.root).normalize().applyQuaternion(inverse)
      cuff.position.subVectors(leg.root, p.pelvis).applyQuaternion(inverse).addScaledVector(axis, 0.135)
      cuff.quaternion.setFromUnitVectors(DOWN, axis)
      this.straps[i * 2].fit(cuff, knot.position)
      this.straps[i * 2 + 1].fit(cuff, knot.position)
    }
    // Gravity and hip acceleration in the moving belt frame. Reset on a restart,
    // and keep the draw spines outside the right leg when that knee rises.
    const step = this.started && dt > 0.001 && dt < 0.25 && last.distanceToSquared(p.pelvis) < 0.25 ? dt : 0
    drive.copy(DOWN)
    if (step) {
      delta.subVectors(p.pelvis, last).multiplyScalar(1 / step)
      velocity
        .sub(delta)
        .multiplyScalar(1 / (step * 9.81))
        .clampLength(0, 0.35)
      drive.add(velocity)
      velocity.copy(delta)
    } else velocity.set(0, 0, 0)
    this.started = true
    last.copy(p.pelvis)
    drive.applyQuaternion(inverse)
    const clearance = clamp(0.045 + axis.z * 0.62, 0.025, 0.32)
    for (let i = 0; i < this.draws.length; i++) this.draws[i].sway(drive, time, step, clearance)
    this.bag.sway(drive, time, step, -0.035)
  }
}
