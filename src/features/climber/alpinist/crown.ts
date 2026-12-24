import type { Material } from 'three'
import { bell, clamp, mix, paint, Surface, tau, V, type Point } from './surface'

const { asin, cos, sin, sqrt } = Math
const shades = [0x191513, 0x29211e, 0x372923, 0x45342b]

export function crown(material: Material) {
  const hair = new Surface()
  let seed = 74283
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const edge = (a: number) => {
    const temple = bell((Math.abs(a) - 2.06) / 0.23)
    const part = bell((a - 2.65) / 0.24)
    return asin((4 - 44 * cos(a) - 18 * temple + 3 + 8 * part + 2 * sin(9 * a) - 22) / 95)
  }
  const surface = (a: number, v: number, lift = 0) => {
    const lat = mix(edge(a), Math.PI / 2, v)
    const s = sin(a),
      c = cos(a),
      front = Math.max(0, -c)
    const radius = cos(lat)
    const ridge = 0.7 * cos(33 * a + 5 * v) + 0.5 * sin(19 * a - 4 * v)
    const rise = (ridge + 7 * front * (0.65 + 0.35 * s)) * radius + lift - 13 * clamp(1 - v * 18)
    return V(
      (85 + rise) * radius * s - 5 * v * v,
      22 + (95 + rise) * sin(lat),
      4 + (111 - 8 * front + rise) * radius * c,
    )
  }
  hair.grid(
    88,
    22,
    (u, v) => {
      const a = (u - 0.5) * tau
      const shade = 0.76 + 0.24 * sin(39 * a + v * 7) + 0.16 * cos(16 * a - 5 * v)
      return hair.point(surface(a, v), paint(shades[1], shade))
    },
    true,
    true,
  )
  for (let i = 0; i < 158; i++) {
    const a = tau * (random() - 0.5),
      start = 0.77 * random(),
      height = 1.1 + 1.6 * random()
    const path: Point[] = [],
      widths: number[] = []
    for (let j = 0; j <= 5; j++) {
      const t = j / 5,
        arch = sin(Math.PI * t)
      const angle = a + 0.36 * t + 0.05 * arch * sin(i)
      path.push(surface(angle, start + 0.22 * t, 2 * height * arch - 0.5).toArray())
      widths.push(0.16 + 4.1 * sqrt(Math.max(0, arch)))
    }
    hair.sweep(path, widths, shades[Math.floor(random() * 4)], 0.47, V(...path[0]).normalize(), 5)
  }
  return hair.mesh('Short crown', material)
}
