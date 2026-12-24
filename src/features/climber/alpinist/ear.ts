import { clamp, paint, tau, V, type Surface } from './surface'

export function ear(out: Surface, s: number) {
  const rim = (a: number, r: number) => {
    const h = Math.cos(a)
    return V(
      s * (74 + 4 * h + 6 * r),
      -21 + 30 * r * h,
      3 + 17 * r * Math.sin(a) * (1 + 0.22 * h) + 6 * r * h,
    )
  }
  out.grid(
    24,
    7,
    (u, v) => {
      const r = v < 0.72 ? v / 0.72 : 1 - (v - 0.72) * 0.7
      const p = rim(tau * u, r)
      p.x -= s * Math.max(0, v - 0.72) * 51
      return out.point(p, paint(0x743a2d).lerp(paint(0xc77b58), clamp(r * 1.35)))
    },
    s < 0,
    true,
  )
  const helix = Array.from({ length: 15 }, (_, i) => rim(i * 0.36 - 1.72, 0.91).toArray())
  out.sweep(
    helix,
    helix.map((_, i) => 3.2 * Math.sin(i * 0.208) + 0.8),
    0xc07a59,
  )
  out.sweep(
    [
      [77 * s, -38, 0],
      [80 * s, -30, 8],
      [82 * s, -18, 11],
      [84 * s, -9, 5],
      [84 * s, -6, 0],
    ],
    [1, 3, 2.7, 2, 0.5],
    0xb36b50,
  )
  out.sweep(
    [
      [77 * s, -29, -9],
      [80 * s, -24, -6],
      [78 * s, -18, -9],
    ],
    [1, 4, 1],
    0xc37d5b,
  )
}
