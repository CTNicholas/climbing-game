import { clamp, mix, ramp } from '../../../core/math'
import { eyebrow, freckles, iris, noise, pitted } from './markings'
import { covered, fringe } from './parting'
import { aside, bow, inner, lowerLid, mouth, nostril, outer, parting, pout, pupil, upperLid } from './sculpt'
import { bell } from './surface'

const { abs, atan2, exp, hypot, max, min } = Math

export const ink = { r: 0, g: 0, b: 0, rough: 0, light: 0, bump: 0 }

function wash(r: number, g: number, b: number, t: number) {
  ink.r += (r - ink.r) * t
  ink.g += (g - ink.g) * t
  ink.b += (b - ink.b) * t
}

function tools() {
  return {
    cloud: noise(9173),
    grain: noise(51787),
    lines: noise(7331),
    veins: noise(2221),
    roots: undefined as ((angle: number, y: number) => number) | undefined,
    pores: pitted(30637),
    spots: freckles(),
    brows: [eyebrow(4817), eyebrow(7919)],
    eyes: [iris(6151), iris(3191)],
  }
}
let kit: ReturnType<typeof tools>

export function tone(tan: number, blood: number) {
  ink.r = 0.565 * exp(-0.35 * tan - 0.1 * blood)
  ink.g = 0.342 * exp(-0.66 * tan - blood)
  ink.b = 0.262 * exp(-tan - 0.86 * blood)
  return ink
}

function flesh(x: number, y: number, run: number, spots: number) {
  const { cloud, grain, pores } = kit
  const a = abs(x)
  const patchy = cloud(run / 2.6, y / 2.6) - 0.5,
    broad = cloud(run / 7.4 + 9, y / 7.4) - 0.5,
    tide = cloud(run / 19 + 31, y / 19 + 7) - 0.5
  const oily = bell(x / 17) * bell((y - 14) / 22) + bell(x / 13) * bell((y + 34) / 15)
  const open = 0.3 + 0.7 * min(1, oily + bell((a - 27) / 13) * bell((y + 34) / 13))
  const pit = pores(run, y) * open
  const cell = grain(run * 3.9 + 5, y * 3.9) - 0.5
  const cheek = bell((a - 39) / 17) * bell((y + 30) / 15)
  const blood =
    0.12 +
    0.09 * patchy +
    0.12 * broad +
    0.19 * cheek +
    0.16 * bell(x / 12) * bell((y + 43) / 9) +
    0.2 * bell((a - 13) / 5) * bell((y + 47) / 6) +
    0.13 * bell((a - 31) / 17) * bell((y + 8) / 12) +
    0.08 * bell(x / 15) * bell((y + 97) / 9)
  const tan =
    0.13 +
    0.05 * patchy +
    0.13 * tide +
    0.05 * bell(x / 34) * bell((y - 20) / 18) +
    0.07 * bell((a - 30) / 13) * bell((y + 14) / 5) +
    0.55 * spots +
    0.08 * pit
  tone(tan, blood)
  ink.rough = 0.54 - 0.1 * oily + 0.08 * pit + 0.06 * cell - 0.02 * cheek
  ink.bump = 0.014 * cell - 0.054 * pit + 0.016 * patchy
}

function mouthed(x: number, y: number) {
  const { lines } = kit
  const a = aside(x),
    line = parting(a)
  const upper = y > line
  const edge = upper ? bow(a) : pout(a)
  const full = abs(y - line) / max(0.6, abs(edge - line))
  const ragged = 0.1 * (lines(x * 0.45, y * 0.3) - 0.5)
  const inside = ramp(1.16, 0.84, full + ragged) * ramp(mouth + 0.6, mouth - 2.4, a)
  if (!inside) return
  const fan = x * (1 - 0.012 * (y - line)) + 0.5 * lines(x * 0.2, y * 0.35 + 9)
  const crack = lines(fan * 0.72, y * 0.09 + 20),
    grain = lines(fan * 1.7, y * 0.3 + 50) - 0.5
  const furrow = ramp(0.46, 0.2, crack) * ramp(0.04, 0.3, full) * ramp(1, 0.6, full)
  const rosy = 1 + 0.07 * grain - 0.13 * furrow - 0.16 * bell(full / 0.35)
  const moist = bell((full - 0.42) / 0.3)
  if (upper) wash(0.375 * rosy, 0.142 * rosy, 0.122 * rosy, 0.8 * inside)
  else wash(0.43 * rosy, 0.18 * rosy, 0.152 * rosy, 0.76 * inside)
  ink.rough = mix(ink.rough, 0.44 - 0.07 * moist + 0.09 * grain + 0.06 * furrow, inside)
  ink.bump = mix(ink.bump, 0.05 * grain - 0.12 * furrow, inside)
}

function sighted(x: number, y: number, side: number) {
  const a = abs(x)
  const above = upperLid(a) - y,
    below = y - lowerLid(a)
  if (a < inner - 1 || a > outer + 1) return
  const root = bell((above + 0.45) / 0.75) * ramp(inner + 1, inner + 7, a)
  wash(0.03, 0.016, 0.012, 0.92 * root * ramp(outer + 1, outer - 1, a))
  wash(0.13, 0.065, 0.05, 0.28 * bell((below + 0.4) / 0.35) * ramp(inner + 5, inner + 12, a))
  const inside = min(above, below) * ramp(inner - 0.2, inner + 1.2, a) * ramp(outer + 0.2, outer - 1.2, a)
  if (inside <= 0) return
  const open = ramp(0, 0.22, inside)
  const dx = a - pupil[0],
    dy = y - pupil[1]
  const r = hypot(dx, dy)
  const fibre = kit.eyes[side](atan2(dy, dx))
  const corner = ramp(6.5, 14, abs(dx))
  const vein = ramp(0.55, 0.8, kit.veins(dx * 0.55 + 40, dy * 1.9 + 12)) * corner
  wash(0.47 - 0.1 * corner, 0.4 - 0.17 * corner - 0.07 * vein, 0.36 - 0.17 * corner - 0.07 * vein, open)
  const t = r / 5.8
  const warm = ramp(0.68, 0.34, t + 0.16 * (fibre - 0.5))
  const lit = (0.42 + 1.1 * fibre) * (1 + 0.35 * bell((t - 0.48) / 0.12)) * (1 + 0.55 * ramp(1, -4, dy))
  const glow = lit * (1 - 0.82 * ramp(0.72, 1, t))
  wash(
    mix(0.062, 0.128, warm) * glow,
    mix(0.071, 0.078, warm) * glow,
    mix(0.053, 0.03, warm) * glow,
    open * ramp(6.2, 5.5, r),
  )
  wash(0.004, 0.0035, 0.003, open * ramp(2, 1.7, r))
  wash(0.42, 0.19, 0.155, open * 0.85 * bell((a - 17.6) / 1.5))
  const margin = ramp(0.95, 0.45, below)
  wash(0.45, 0.24, 0.2, open * 0.75 * margin)
  const shade = 1 - 0.74 * exp(-above / 1.5) - 0.2 * exp(-below / 1.1)
  ink.r *= mix(1, shade, open)
  ink.g *= mix(1, shade, open)
  ink.b *= mix(1, shade, open)
  ink.rough = mix(ink.rough, mix(0.07, 0.2, margin), open)
  ink.bump *= 1 - open
}

function rooted(angle: number, y: number) {
  const hair = max(covered(angle, y), kit.roots?.(angle, y) ?? 0)
  if (!hair) return
  wash(0.042, 0.019, 0.011, 0.96 * hair)
  ink.rough = mix(ink.rough, 0.7, hair)
  ink.bump += 0.04 * hair
}

export function* engrave() {
  kit.roots ??= yield* fringe()
}

export function touch(
  angle: number,
  x: number,
  y: number,
  run: number,
  front: boolean,
  hollow: number,
  crease: number,
) {
  kit ??= tools()
  flesh(x, y, run, front ? kit.spots.at(x, y) : 0)
  rooted(angle, y)
  if (front) {
    const hair = kit.brows[x < 0 ? 0 : 1].at(abs(x), y)
    if (hair) {
      wash(0.066, 0.031, 0.016, 0.94 * hair)
      ink.rough = mix(ink.rough, 0.86, hair)
      ink.bump += 0.05 * hair
    }
    if (y < -56 && y > -88) mouthed(x, y)
    if (y < 6 && y > -18) sighted(x, y, x < 0 ? 0 : 1)
  }
  const dusk = clamp(0.55 * hollow + 0.62 * crease)
  const dark = front ? nostril(abs(x), y) : 0
  const depth = 1 - 0.93 * dark
  ink.r *= (1 - 0.3 * dusk) * depth
  ink.g *= (1 - 0.52 * dusk) * depth
  ink.b *= (1 - 0.56 * dusk) * depth
  ink.light = clamp((1 - 0.5 * hollow - 0.4 * crease) * (1 - 0.8 * dark))
  ink.rough += 0.3 * dark
}
