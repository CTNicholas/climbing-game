import * as T from 'three'
import { helmet } from './helmet'
import { bell, clamp, finish, mix, paint, Surface, tau, V, type Point } from './surface'

// Horizontal sections through the mental eminence, jaw, lips, nose, orbits and vault.
// Height, half width, anterior and posterior Z, nasal projection and breadth.
const sections = [
  [-116, 1, -68, -66], [-114, 18, -82, -50], [-108, 31, -90, -28],
  [-100, 42, -93, -8], [-93, 50, -92, 11], [-86, 56, -88, 26],
  [-81, 58, -89, 37], [-75, 61, -92, 48], [-70, 62, -91, 59],
  [-65, 63, -93, 68], [-55, 65, -91, 81], [-51, 66, -90, 84, 6, 10],
  [-47, 67, -88, 88, 19, 13], [-43, 68, -86, 90, 29, 13],
  [-38, 69, -85, 92, 31, 12], [-31, 71, -85, 96, 25, 10],
  [-21, 72, -84, 99, 18, 10], [-12, 73, -82, 101, 13, 10],
  [-5, 73, -82, 102, 10, 10], [4, 74, -88, 102, 5, 13],
  [10, 74, -91, 102], [18, 75, -89, 102], [32, 75, -87, 101],
  [55, 71, -79, 95], [81, 55, -61, 72], [99, 29, -31, 45], [105, 1, 3, 5],
]
const skin = 0xb77957

function face(out: Surface) {
  const rows = sections.length - 1
  out.grid(112, rows * 2, (u, v) => {
    const i = Math.min(Math.floor(v * rows), rows - 1), f = v * rows - i
    const get = (c: number) => mix(sections[i][c] ?? 0, sections[i + 1][c] ?? 0, f)
    const y = get(0), w = get(1), front = get(2), back = get(3), x = w * Math.sin(tau * u)
    const c = Math.cos(tau * u), ax = Math.abs(x)
    let z = (front + back) / 2 - (back - front) / 2 * (c < 0 ? c : c ** .68)
    const tint = paint(skin)
    if (c > 0) {
      const orbit = bell((ax - 32) / 18) * bell((y + 6) / 12)
      z += 5 * orbit - get(4) * bell(x / (get(5) || 1))
        - 7 * bell((ax - 44) / 17) * bell((y + 26) / 13)
        - 7 * bell((ax - 14) / 6) * bell((y + 44) / 6)
        - 4 * bell((ax - 28) / 19) * bell((y - 7) / 7)
      tint.lerp(paint(0x663e31), orbit * .85)
      const jaw = clamp((-y - 78 + 49 * (ax / w) ** 2) / 11)
      const moustache = bell((y + 59) / 6) * bell(x / 21)
      const stubble = Math.max(jaw, moustache, bell((y + 67) / 16) * bell((ax - 24) / 6))
      tint.lerp(paint(0x30241f), stubble * (.87 + .09 * Math.sin(x * y)))
    }
    tint.multiplyScalar(.98 - .28 * clamp((y - 5) / 27) + .04 * Math.cos(x * 8 + y * 11))
    return out.point(V(x, y, z), tint)
  }, false, true)

  // Lip rolls under the moustache and a fine recessed mouth line.
  for (const side of [-1, 1]) {
    out.grid(24, 4, (u, v) => {
      const x = u * 44 - 22, h = Math.sin(Math.PI * u)
      const y = -70 + h * 2 + side * h * v * (side > 0 ? 4 : 5.5)
      const z = -93.2 + x * x * .012 - 2.5 * Math.sin(Math.PI * v) * h
      return out.point(V(x, y, z), paint(v === 0 ? 0x3d201b : side < 0 ? 0xad6250 : 0x854639))
    }, side < 0)
  }
}

function features(out: Surface, s: number) {
  out.sweep([[5*s,-47,-103],[9*s,-46,-102],[15*s,-46,-98],[18*s,-44,-94]],
    [0, 1.7, 1.9, 0], 0x46261d, .9, V(0, 1))
  // Tapered lids roll back into the orbit on both sides of the eye.
  const eye = (u: number, v: number): Point => {
    const x = 17 + 29 * u, w = Math.sin(Math.PI * u)
    return [x*s, -6 + (v - .44) * 7 * w + u, -81 + (x - 16) * .39 - 3 * w]
  }
  out.grid(22, 8, (u, v) => {
    const r = Math.hypot((u - .47) * 29, (v - .62) * 7)
    const c = r < 2.7 ? 0x140f0c : r < 5.5 ? 0x483323 : 0xbc9a81
    return out.point(V(...eye(u, v)), paint(c, 1.1 - v * .44))
  }, s < 0)
  for (const lid of [0, 1]) {
    out.grid(16, 6, (u, v) => {
      const [x, y, z] = eye(u, lid)
      const t = v * v, edge = 2*u - 1
      return out.point(V(x + s*edge*v*5, y + (lid ? 9 : -11)*v,
        z - .65 + 13*t + 2*bell((v-.54)/.13)), paint(lid ? 0x925139 : 0xac6c4b, .83 + .17*v))
    }, (s < 0) !== (lid === 0))
    const path = Array.from({ length: 9 }, (_, i) => eye(i / 8, lid))
    out.sweep(path, [.2,1,1.5,1.6,1.7,1.5,1.25,1,.2], lid ? 0x623124 : 0xb37050, .88, V(0, 1))
  }
  out.sweep([[14*s, 4,-91],[19*s,6,-92],[31*s,9,-89],[43*s,9,-83],[51*s,6,-77],[55*s,3,-71]],
    [.5,3.6,4,3,2,0], 0x372722, .48, V(0,0,1))

  // Ear with a rolled helix, shadowed concha, inner cartilage and lobule.
  const rim = (a: number, r: number) => {
    const h = Math.cos(a)
    return V(s * (74 + 4*h + 6*r), -21 + 30*r*h,
      3 + 17*r*Math.sin(a)*(1 + .22*h) + 6*r*h)
  }
  out.grid(24, 7, (u, v) => {
    const r = v < .72 ? v / .72 : 1 - (v - .72) * .7
    const p = rim(tau * u, r)
    p.x -= s * Math.max(0, v - .72) * 51
    return out.point(p, paint(0x743a2d).lerp(paint(0xc77b58), clamp(r * 1.35)))
  }, s < 0, true)
  const helix = Array.from({ length: 15 }, (_, i) => rim(i * .36 - 1.72, .91).toArray())
  out.sweep(helix, helix.map((_, i) => 3.2 * Math.sin(i * .208) + .8), 0xc07a59)
  out.sweep([[77*s,-38,0],[80*s,-30,8],[82*s,-18,11],[84*s,-9,5],[84*s,-6,0]],
    [1,3,2.7,2,.5], 0xb36b50)
  out.sweep([[77*s,-29,-9],[80*s,-24,-6],[78*s,-18,-9]], [1,4,1], 0xc37d5b)
}

function hair(out: Surface) {
  // Fitted cap and broken, shingled locks. Root direction follows the occiput.
  const scalp = (a: number, v: number, lift = 0) => {
    const c = Math.cos(a)
    const border = -57 - 27*c + 32*bell((Math.abs(a) - 1.53) / .34)
    const y = mix(51, border, v)
    const r = 1 - .000098 * Math.min(y + 22, 0) ** 2 - .095 * clamp((v-.94)/.06)
      - .13 * clamp((Math.abs(a)-1.97)/.07)
    return V(Math.sin(a)*(77*r + lift), y, 4 + c*(101*r + lift))
  }
  const extent = 2.04
  out.grid(52, 12, (u,v) =>
    out.point(scalp((u * 2 - 1) * extent, v), paint(0x241c19)), false)
  // Keep the local random stream independent of the terrain generator.
  let seed = 294454
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 230; i++) {
    const a = (next() * 2 - 1) * extent
    const v = .32 + .72 * next()
    const angle = .07 * Math.sin(7*a) + .1 * (next() - .45)
    const normal = V(Math.sin(a), -.18, Math.cos(a))
    const path = [scalp(a,v-.27,-1), scalp(a+.3*angle,v-.15,2),
      scalp(a+.8*angle,v-.05,3), scalp(a+angle,v+.025,.3)]
    out.sweep(path.map(p => p.toArray()), [1, 3.4, 2.4, .12],
      [0x161212,0x29221f,0x352821,0x45352a][Math.floor(next()*4)], .55, normal, 5)
  }
}

export function head(material: T.Material) {
  const skull = new T.Group(), flesh = new Surface(), locks = new Surface()
  face(flesh)
  features(flesh, -1)
  features(flesh, 1)
  hair(locks)
  skull.name = 'Head'
  skull.scale.setScalar(.001)
  skull.add(flesh.mesh('Skull, eyes, ears and stubble', material), locks.mesh('Nape and sideburns', finish(.83, .09)), ...helmet())
  return skull
}

export function neck(material: T.Material) {
  const out = new Surface()
  const sections = [[0, 65, 68], [30, 61, 65], [63, 55, 61], [93, 53, 59], [121, 56, 59], [150, 58, 61]]
  out.grid(40, sections.length - 1, (u, v) => {
    const [y, w, d] = sections[Math.round(v * (sections.length - 1))]
    const a = tau * u, tendon = 4 * bell((Math.abs(Math.sin(a)) - .38 - .56*v) / .13)
    return out.point(V(Math.sin(a)*(w+tendon), y, -Math.cos(a)*(d+tendon)), paint(skin, .88 - .36*v*v))
  }, false, true)
  return out.mesh('Neck', material)
}
