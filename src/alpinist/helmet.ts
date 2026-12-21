import { bell, clamp, finish, mix, paint, Surface, tau, V, type Point } from './surface'

const rad = Math.PI / 180
const orange = 0xff5708
const graphite = 0x252529
const apron = (a: number) =>
  5 + 2 * Math.cos(a * rad * 2) - 4 * bell((a - 65) / 21) - 30 / (1 + Math.exp((113 - a) / 5))

// Unwrapped mould: azimuth from brow to nape and latitude above the hard hat's belt.
// A slightly pinched crown, flared brow, eyebrow ridge and two pressed channels.
function shell(a: number, lat: number, depth: number, side: number) {
  const s = Math.sin(a * rad),
    c = Math.cos(a * rad),
    h = lat - apron(a)
  const t = Math.cos(lat * rad)
  const flare = 5 * bell(h / 6) * clamp(c * 1.6)
  const rib =
    1.9 * bell((lat - 20 + 9 * c) / 4) -
    1.7 * bell((lat - 42 + 7 * c) / 4) +
    1.9 * bell((s * t - 0.47) / 0.09) * clamp(lat / 40)
  const r = t * (1 + 0.045 * Math.sin(lat * rad) + (rib + flare - depth) / 108)
  return V(side * s * 104 * r, 22 + Math.sin(lat * rad) * (110 - depth), 4 - 126 * c * r)
}

// Four control points per aperture (in its own panel), in mould order.
type Window = [number, number, number, number, number, number, number, number]
const vents: Record<string, Window> = {
  '1:1': [0.13, 0.38, 0.82, 0.12, 0.95, 0.78, 0.44, 0.73],
  '2:1': [0.06, 0.13, 0.65, 0.14, 0.96, 0.72, 0.19, 0.81],
  '3:1': [0.05, 0.64, 0.41, 0.14, 0.91, 0.18, 0.88, 0.65],
  '4:1': [0.13, 0.16, 0.94, 0.17, 0.68, 0.84, 0.07, 0.71],
  '5:1': [0.09, 0.16, 0.91, 0.34, 0.89, 0.85, 0.27, 0.83],
  '2:2': [0.22, 0.15, 0.79, 0.19, 0.93, 0.74, 0.65, 0.62],
  '3:2': [0.08, 0.19, 0.58, 0.13, 0.86, 0.66, 0.19, 0.79],
  '4:0': [0.14, 0.51, 0.51, 0.34, 0.87, 0.84, 0.09, 0.83],
  '5:0': [0.46, 0.38, 0.91, 0.36, 0.93, 0.83, 0.12, 0.83],
}

function mould(out: Surface, liner: Surface, side: number) {
  const edges = [0, 38, 72, 102, 129, 155, 180]
  const steps = [0, 10, 26, 43, 63, 90]
  const seams = new Map<string, number>()
  const reverse = side < 0
  for (let col = 0; col < edges.length - 1; col++) {
    const angle = (u: number) => mix(edges[col], edges[col + 1], u)
    // Rolled orange lip over the exposed foam bumper.
    const profile = [
      [1.2, 0],
      [0.4, 0.12],
      [0, 0.75],
      [-0.2, 2],
      [0, 4],
      [0.8, 6],
    ]
    out.grid(
      10,
      profile.length - 1,
      (u, v) => {
        const a = angle(u),
          [dy, inset] = profile[Math.round(v * (profile.length - 1))]
        return out.point(shell(a, apron(a) + dy, inset, side), paint(orange, 1 - v * 0.5))
      },
      !reverse,
    )
    const foam = [
      [4, 5],
      [-1, 5],
      [-2.8, 6],
      [-3.5, 9],
      [-3.4, 14],
      [-1, 19],
      [1, 20],
    ]
    liner.grid(
      10,
      foam.length - 1,
      (u, v) => {
        const a = angle(u),
          [dy, inset] = foam[Math.round(v * (foam.length - 1))]
        return liner.point(
          shell(a, apron(a) + dy, inset, side),
          paint(0x363335, 0.83 + 0.15 * Math.sin(46 * a)),
        )
      },
      !reverse,
    )

    for (let row = 0; row < steps.length - 1; row++) {
      const vent = vents[`${col}:${row}`]
      const coords = (u: number, v: number) => {
        const a = angle(u)
        return [a, mix(row ? steps[row] : apron(a) + 1.2, steps[row + 1], v)]
      }
      const skin = (u: number, v: number) => {
        const [a, t] = coords(u, v)
        const key = `${a.toFixed(4)}:${t.toFixed(4)}`
        if (!seams.has(key)) seams.set(key, out.point(shell(a, t, 0, side), paint(orange)))
        return seams.get(key)!
      }
      if (!vent) {
        out.grid(10, 6, skin, reverse)
        continue
      }
      // Flow quads from the panel perimeter down the rolled inlet and into a
      // black throat. The foam sits well behind the mouth, not on the paint.
      const border: [number, number][] = []
      for (let i = 0; i < 10; i++) border.push([i / 10, 0])
      for (let i = 0; i < 6; i++) border.push([1, i / 6])
      for (let i = 0; i < 10; i++) border.push([1 - i / 10, 1])
      for (let i = 0; i < 6; i++) border.push([0, 1 - i / 6])
      let prev = border.map(([u, v]) => skin(u, v))
      const bevel = [
        [0.5, 0, 1],
        [0.83, -0.65, 1],
        [0.95, -0.65, 1],
        [1, 0.3, 0.9],
        [1.025, 3.2, 0.42],
        [1.03, 4.2, 0.17],
        [1.04, 5.2, 0.03],
        [1.04, 12.5, 0.016],
      ]
      for (const [amount, depth, value] of bevel) {
        const next = border.map(([x, y]) => {
          const k = Math.pow((2 * x - 1) ** 6 + (2 * y - 1) ** 6, -1 / 6)
          const s = 0.5 + (x - 0.5) * k,
            t = 0.5 + (y - 0.5) * k
          const hole = (i: number) => mix(mix(vent[i], vent[i + 2], s), mix(vent[i + 6], vent[i + 4], s), t)
          const [a, lat] = coords(mix(x, hole(0), amount), mix(y, hole(1), amount))
          return out.point(
            shell(a, lat, depth, side),
            paint(value < 0.1 ? 0x211c1b : orange, value < 0.1 ? 0.6 : value),
          )
        })
        out.join(prev, next, reverse)
        prev = next
      }
      liner.grid(
        6,
        4,
        (u, v) => {
          const [a, t] = coords(u, v)
          return liner.point(shell(a, t, 12, side), paint(0x0d0d10))
        },
        reverse,
      )
    }
  }
}

function fittings(web: Surface, parts: Surface, s: number) {
  // Temple washer and helmet light keepers, with countersunk fasteners.
  for (const [a, t, size] of [
    [105, 6, 10],
    [151, -12, 5],
    [41, 7.5, 4],
  ]) {
    const centre = shell(a, t, 0, s)
    const axis = shell(a, t, -1, s).sub(centre).normalize()
    const across = V(0, 1).cross(axis).normalize(),
      up = axis.clone().cross(across)
    const lip = [
      [1, -1],
      [0.99, 1.6],
      [0.87, 2.6],
      [0.43, 3],
      [0.35, 2],
      [0.22, 2.2],
      [0.05, 2],
    ]
    parts.grid(
      20,
      lip.length - 1,
      (u, v) => {
        const i = Math.round(v * (lip.length - 1)),
          [r, height] = lip[i]
        const p = centre
          .clone()
          .addScaledVector(axis, height)
          .addScaledVector(up, size * r * Math.cos(tau * u))
          .addScaledVector(across, size * r * Math.sin(tau * u))
        return parts.point(p, paint(i === 5 ? 0x887870 : i < 4 ? graphite : 0x100f0e))
      },
      false,
      true,
    )
    if (a !== 105) {
      const clip: Point[] = [0, -2, -5, -9, -10].map((dt, i) =>
        shell(a, t + dt * (a > 90 ? 1 : 0.38), -[0, 1, 2, 3, 4][i], s).toArray(),
      )
      parts.sweep(clip, [5, 7, 7, 6.5, 5], graphite, 0.24, axis)
    }
  }
  const strap = (path: Point[], width: number, color = graphite) => {
    const normal = V(s)
    web.sweep(
      path,
      path.map(() => width),
      color,
      0.2,
      normal,
    )
    const selvedge: Point[] = path.map(([x, y, z]) => [x + 1.25 * s, y, z + width * 0.55])
    web.sweep(
      selvedge,
      path.map(() => 0.55),
      0x6a5544,
      0.8,
      normal,
      5,
    )
  }
  strap(
    [
      [84 * s, 29, -47],
      [76 * s, 4, -35],
      [75 * s, -26, -31],
      [69 * s, -57, -23],
      [63 * s, -72, -23],
    ],
    6.6,
  )
  strap(
    [
      [81 * s, 16, 54],
      [78 * s, -20, 38],
      [74 * s, -47, 11],
      [65 * s, -68, -21],
    ],
    6.6,
  )
  strap(
    [
      [65 * s, -68, -22],
      [60 * s, -83, -31],
      [47 * s, -102, -43],
      [28 * s, -112, -47],
      [0, -115, -49],
    ],
    8,
  )
  parts.sweep(
    [
      [68 * s, -56, -19],
      [67 * s, -60, -20],
      [62 * s, -72, -25],
      [61 * s, -75, -27],
    ],
    [10, 13, 9, 7],
    0x151517,
    0.41,
    V(s),
  )
  parts.sweep(
    [
      [68 * s, -65, -22],
      [67 * s, -68, -24],
    ],
    [7, 7],
    0x95522b,
    0.35,
    V(s),
  )
  const band: Point[] = []
  for (let i = 0; i <= 10; i++) {
    const t = (i * Math.PI) / 20
    band.push([s * 81 * Math.cos(t), -9 - 34 * Math.sin(t), 14 + 86 * Math.sin(t)])
  }
  web.sweep(
    band,
    band.map(() => 8),
    0x2e2c2c,
    0.28,
    V(s),
  )
}

export function helmet() {
  const outer = new Surface(),
    liner = new Surface(),
    hardware = new Surface()
  for (const side of [-1, 1]) {
    mould(outer, liner, side)
    fittings(liner, hardware, side)
  }
  hardware.sweep(
    [
      [0, -43, 94],
      [0, -43, 101],
      [0, -43, 104],
      [0, -43, 108],
      [0, -43, 108],
    ],
    [14, 14, 12, 11, 0.1],
    0x232322,
    1,
    V(1),
    24,
  )
  for (let i = 0; i < 14; i++) {
    const a = (tau * i) / 14
    hardware.sweep(
      [
        [12 * Math.cos(a), -43 + 12 * Math.sin(a), 103],
        [10 * Math.cos(a), -43 + 10 * Math.sin(a), 108],
      ],
      [1.35, 1],
      0x48413d,
      1,
      V(1),
      5,
    )
  }
  return [
    outer.mesh('Vented orange polycarbonate shell', finish(0.34, 0.017, 0.045)),
    liner.mesh('EPS liner and chin webbing', finish(0.91, 0.16)),
    hardware.mesh('Ratchet, keepers and rivets', finish(0.42, 0.03, 0.26)),
  ]
}
