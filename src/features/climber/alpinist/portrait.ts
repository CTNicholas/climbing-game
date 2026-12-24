import * as T from 'three'
import { ramp } from '../../../core/math'
import { bare } from './complexion'
import { tone } from './makeup'
import { random } from './markings'
import { column, inner, level, lowerLid, onFace, outer, sculpt, upperLid } from './sculpt'
import { bell, clamp, mix, Surface, tau, V } from './surface'

const { abs, cos, hypot, round, sin } = Math
const white = new T.Color(1, 1, 1)
const lash = new T.Color(0.018, 0.01, 0.007)
const place = ({ x, y, z }: ReturnType<typeof sculpt>) => V(x, y, z)

function flesh(tan: number, blood: number, gain = 1) {
  const { r, g, b } = tone(tan, blood)
  return new T.Color(r * gain, g * gain, b * gain)
}

const outline = [29, 27.5, 18.5, 18.5, 26, 19, 12.5, 20.5]
function rim(turn: number) {
  const at = ((turn / tau) * 8 + 8) % 8,
    i = Math.floor(at),
    t = at - i
  const [a, b, c, d] = [i + 7, i, i + 1, i + 2].map((k) => outline[k % 8])
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

function ear(out: Surface, s: number) {
  const centre = V(74.4 * s, -20, 6)
  const back = V(0.36 * s, 0.05, 0.93).normalize(),
    up = V(0.09 * s, 0.98, 0.17)
  up.addScaledVector(back, -up.dot(back)).normalize()
  const away = V().crossVectors(up, back).multiplyScalar(s)
  const rows = [0, 0.14, 0.28, 0.4, 0.5, 0.6, 0.69, 0.77, 0.84, 0.9, 0.95, 1, 1.01, 0.93, 0.6]
  const depth = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.3, 1.6, 4, 6.5, 13]
  out.grid(
    34,
    rows.length - 1,
    (u, v) => {
      const j = round(v * (rows.length - 1)),
        r = rows[j]
      const turn = tau * u,
        degrees = u > 0.72 ? 360 * u - 360 : 360 * u
      const f = r * rim(turn) * sin(turn),
        g = r * rim(turn) * cos(turn)
      const curl = ramp(-96, -58, degrees) * ramp(168, 128, degrees)
      const rear = ramp(-12, 30, degrees) * ramp(172, 132, degrees)
      const bowl = bell(hypot(f - 1, (g + 4) * 0.85) / 7.4)
      const crus = bell((g - 1.5 + 0.35 * (f + 6)) / 2.2) * bell((f + 6) / 6)
      let h =
        3.2 * bell((r - 0.92) / 0.085) * curl -
        1.8 * bell((r - 0.76) / 0.075) * rear +
        3 * bell((r - 0.57) / 0.11) * rear -
        4.8 * bowl +
        1.8 * crus +
        4.6 * bell(hypot((f + 9.4) * 1.2, (g + 7) * 0.8) / 3.9) +
        2.8 * bell(hypot(f + 3, g + 16.5) / 4.4) +
        1.2 * bell(hypot(f, g + 23) / 7) +
        1.6 * r * r * rear
      const ahead = abs(((degrees + 638) % 360) - 180)
      h -= (7 * ramp(0.66, 1, r) + 1.5 * r * r) * ramp(74, 26, ahead) + depth[j]
      const p = centre.clone().addScaledVector(back, f).addScaledVector(up, g).addScaledVector(away, h)
      const shade = 1 - 0.55 * bowl - 0.28 * bell((r - 0.76) / 0.075) * rear - 0.05 * depth[j]
      return out.point(p, flesh(0.12, 0.34 + 0.2 * curl * bell((r - 0.95) / 0.12), shade))
    },
    s < 0,
    true,
  )
}

function lashes(out: Surface, s: number) {
  const next = random(s < 0 ? 5209 : 8467)
  for (const [lower, count] of [
    [0, 64],
    [1, 24],
  ]) {
    for (let i = 0; i < count; i++) {
      const t = (i + 0.2 + 0.6 * next()) / count
      const a = mix(inner + 3.4, outer + 0.5, t)
      const root = place(onFace(s * a, lower ? lowerLid(a) - 0.25 : upperLid(a) + 0.15, 0.25))
      const long = lower ? 2.6 + 1.5 * next() : mix(4.4, 7.6, ramp(0, 0.7, t)) * (0.84 + 0.3 * next())
      const splay = (t - 0.36) * (lower ? 0.9 : 1.15) + 0.12 * (next() - 0.5) + 0.13 * sin(2.1 * i)
      const wide = (lower ? 0.045 : 0.088) * (0.8 + 0.5 * next())
      const rise = lower ? -0.55 : 0.66 + 0.16 * next()
      let before: number[] = []
      for (const k of [0, 0.36, 0.7, 1]) {
        const reach = long * k,
          forward = reach * (0.93 - 0.34 * k)
        const p = root
          .clone()
          .add(V(s * splay * reach, reach * (rise * k - (lower ? 0.12 : 0.1)), -forward - 0.1))
        const half = wide * (1 - k) ** 0.7
        const row = [out.point(p.clone().setX(p.x - half), lash)]
        if (half) row.push(out.point(p.setX(p.x + half), lash))
        if (before.length) {
          out.faces.push(before[0], row[0], before[1])
          if (row.length > 1) out.faces.push(before[1], row[0], row[1])
        }
        before = row
      }
    }
  }
}

export function portrait() {
  const out = new Surface()
  const columns = 92,
    rows = 84
  out.grid(columns, rows, (u, v) => out.point(place(sculpt(column(u), level(v))), white))
  const seam = out.positions.length / 3
  for (const s of [-1, 1]) ear(out, s)
  const solid = out.faces.length
  const first = out.positions.length / 3
  for (const s of [-1, 1]) lashes(out, s)
  for (let i = 0; i < out.uv.length / 2; i++) {
    const on = i < seam
    out.uv[2 * i] = on ? (i % (columns + 1)) / columns : bare
    out.uv[2 * i + 1] = on ? Math.floor(i / (columns + 1)) / rows : 0.5
  }
  const geometry = out.geometry()
  const { normal } = geometry.attributes
  for (let i = first; i < normal.count; i++) normal.setXYZ(i, 0, 0.3, -0.95)
  geometry.userData.solid = solid
  return geometry
}

export function throat() {
  const out = new Surface()
  const sections = [
    [0, 60, 63],
    [22, 55, 58.5],
    [48, 50.5, 55],
    [74, 48.4, 53],
    [98, 47.8, 52.4],
    [124, 49, 53],
    [150, 51, 55],
  ]
  const rows = 2 * (sections.length - 1)
  out.grid(
    48,
    rows,
    (u, v) => {
      const at = clamp(v * 0.9999) * (sections.length - 1),
        i = Math.floor(at)
      const [y, w, d] = [0, 1, 2].map((c) => mix(sections[i][c], sections[i + 1][c], at - i))
      const a = tau * u,
        front = cos(a)
      const cord = bell((abs(sin(a)) - 0.2 - 0.66 * v) / 0.17) * ramp(-0.5, 0.2, front) * ramp(0, 0.16, v)
      const pit = bell(sin(a) / 0.2) * bell(v / 0.2) * ramp(0, 0.5, front)
      const swell =
        2.6 * cord - 4 * pit + 1.6 * bell(sin(a) / 0.3) * bell((v - 0.6) / 0.2) * ramp(0, 0.5, front)
      const shade = 0.98 - 0.3 * v * v - 0.12 * pit + 0.05 * cord
      return out.point(
        V(sin(a) * (w + swell), y, -front * (d + swell)),
        flesh(0.16 + 0.05 * sin(5 * a + 9 * v), 0.16 + 0.05 * sin(3 * a - 12 * v), shade),
      )
    },
    false,
    true,
  )
  for (let i = 0; i < out.uv.length; i += 2) {
    out.uv[i] = bare
    out.uv[i + 1] = 0.5
  }
  return out.geometry()
}
