const { min, max } = Math
export const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function ramp(a: number, b: number, value: number) {
  const u = clamp((value - a) / (b - a))
  return u * u * (3 - 2 * u)
}
