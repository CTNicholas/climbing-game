import * as T from 'three'
import { clamp, ramp } from '../../../core/math'
import type { Dye } from './outfits'

const tau = Math.PI * 2
const bell = (x: number) => 1 / (1 + x * x)

const chart = [
  '1111111111111111',
  '2222222222222222',
  '3333333333333333',
  '1010101010101010',
  '0565065605650656',
  '1010101010101010',
  '2222222222222222',
  '3333333333333333',
  '1212121212121212',
  '0000000333000000',
  '0010003202300010',
  '0131033000330131',
  '0010330050033010',
  '0003300555003300',
  '0033004545400330',
  '0331055333550133',
  '3310443242344013',
  '0331055333550133',
  '0033004545400330',
  '0003300555003300',
  '0010330050033010',
  '0131033000330131',
  '0010003202300010',
  '0000000333000000',
  '1212121212121212',
  '3333333333333333',
  '2222222222222222',
  '1000100010001000',
  '2303230323032303',
  '0333033303330333',
  '3050305030503050',
  '0010001000100010',
  '4444444444444444',
  '5555555555555555',
  '2222222222222222',
  '3333333333333333',
  '1111111111111111',
]

function bitmap(data: Uint8Array, w: number, h: number) {
  const tex = new T.DataTexture(data, w, h)
  tex.wrapS = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

export const ribs = 44
const dimensions = {
  body: [1024, 512],
  sleeve: [512, 768],
  cuff: [ribs * 16, 288],
  seat: [768, 192],
  leg: [512, 896],
}

type Panel = keyof typeof dimensions
const fabrics: Partial<Record<Panel, ReturnType<typeof bake>>> = {}

function bake(part: Panel) {
  const [w, h] = dimensions[part]
  const wool = part === 'body' || part === 'sleeve' || part === 'cuff'
  const fabric = new Uint8ClampedArray(w * h * 4),
    normal = new Uint8Array(w * h * 4)
  const height = new Float32Array(w * h)
  let seed = 731
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) | 0) / 4294967296
  const flecks = Float32Array.from({ length: 64 * 64 }, noise)
  function mottling(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y)
    const a = i & 63,
      b = (i + 1) & 63,
      l = (j & 63) << 6,
      r = ((j + 1) & 63) << 6
    const s = x - i,
      t = y - j
    return (
      ((1 - s) * flecks[l + a] + s * flecks[l + b]) * (1 - t) +
      ((1 - s) * flecks[r + a] + s * flecks[r + b]) * t
    )
  }

  for (let x = 0; x < w; x++) {
    const u = x / w,
      lateral = Math.cos(u * tau),
      across = Math.sin(u * tau)
    const edge = Math.abs(across),
      column = (u * 352) % 1
    for (let y = 0; y < h; y++) {
      const v = y / h,
        i = y * w + x
      const fine = noise(),
        fuzz = mottling(u * 128, y / 4)
      const cloud = mottling(u * 16, y / 47) + mottling(u * 64, y / 19) * 0.55
      let panel = 0,
        yarn = 0
      let relief = fine * 0.22,
        gain = 1 + fuzz * 0.14 + cloud * 0.12,
        dust = fine * 15
      if (wool) {
        const nap = mottling(u * 64, y / 11 + cloud)
        const wear =
          part === 'cuff'
            ? 0.78
            : part === 'sleeve'
              ? bell((v - 0.8) / 0.13)
              : bell((v - 0.17) / 0.09) * Math.max(0, -across)
        gain += 0.19 * nap + 0.09 * cloud
        relief += 0.12 * nap
        dust += 12 * fuzz + 7 * fine + wear * Math.max(0, 4 + 27 * nap + 26 * cloud + 13 * fine)
      }
      if (part === 'cuff') {
        panel = (v > 0.32 && v < 0.38) || (v > 0.405 && v < 0.43) ? 3 : 1
        const wale = u * ribs + 0.019 * Math.sin(9 * v + u * tau * 3) + 0.012 * fuzz
        const rib = Math.cos(wale * tau)
        const loop = Math.cos((v * 43 + 0.36 * Math.abs(((2 * wale + 1.5) % 1) - 0.5) + 0.037 * fuzz) * tau)
        const strand = Math.cos(wale * 2 * tau)
        relief += 0.51 * rib - 0.18 * strand + 0.17 * loop
        gain += 0.107 * rib - 0.041 * strand + 0.072 * loop + 0.08 * fuzz - 0.045
        dust += fine * 12
      } else if (wool) {
        const body = part === 'body'
        const course = body ? 0.06 + 0.51 * v : v
        const rib = body && (course > 0.517 || course < 0.123)
        const stitch = body ? column : (u * 128) % 1
        const loop = Math.sin(Math.abs(stitch - 0.5) * 5.4 + y * 2.18 + 0.56 * fuzz)
        const wale = -Math.cos(stitch * tau)
        relief += wale * 0.15 + loop * 0.136
        gain += wale * 0.05 + loop * 0.064
        if (rib) {
          panel = 1
          const cable = Math.cos(stitch * Math.PI + Math.PI * Math.floor(u * (body ? 352 : 128)))
          gain += cable * 0.119 - 0.065
          relief += cable * 0.47
        } else if (body) {
          const line = course - 0.009 * lateral ** 2
          panel = line < 0.17 ? 2 : line < 0.174 ? 3 : 0
          const row = Math.floor(
            (course - 0.333 - 0.046 * lateral ** 2) * 316 + 0.39 * Math.abs(stitch - 0.5) + 0.36 * cloud,
          )
          if (row >= 0 && row < chart.length) yarn = Number(chart[row][(Math.floor(u * 352) + 8) % 16])
        } else {
          const line = v + 0.035 * lateral
          panel = line > 0.641 ? 2 : line > 0.632 ? 3 : 0
        }
      } else {
        const twill = Math.sin((x + y * 1.33) * 1.57)
        relief += twill * 0.097
        gain += twill * 0.045
        if (part === 'leg') {
          const outside = clamp(lateral)
          const knee = bell((v - 0.49) / 0.084) * clamp(0.56 + across)
          const wear = knee + outside * (0.7 * bell((v - 0.285) / 0.089) + 0.42 * bell((v - 0.95) / 0.061))
          dust += wear * Math.max(0, 15 + 53 * cloud + 24 * fuzz + fine * 27)
          if (v > 0.38 + 0.025 * lateral && v < 0.61 - 0.023 * lateral) {
            gain *= 0.95
            if (across > -0.14) panel = 2
          }
          if (v > 0.949) {
            gain *= 0.85
            panel = v < 0.955 ? 3 : 1
          }
        } else {
          if (v > 0.786) panel = 1
          gain += 0.14 * bell((v - 0.38) * 6)
        }
      }

      const centreSeam = part === 'seat'
      let seam = (Math.asin(centreSeam ? Math.abs(lateral) : edge) * w) / tau
      if ((part === 'sleeve' || part === 'cuff') && lateral > 0) seam = w
      if ((part === 'body' && v > 0.52) || (part === 'sleeve' && v > 0.89)) seam = w
      if (part === 'sleeve') seam = Math.min(seam, v * h)
      if (part === 'leg') {
        seam = Math.min(seam, h * Math.abs(v - 0.949))
        if (across > -0.14)
          seam = Math.min(
            seam,
            h * Math.abs(v - 0.38 - 0.025 * lateral),
            h * Math.abs(v - 0.61 + 0.023 * lateral),
          )
      } else if (part === 'seat') {
        if (across < -0.32 && across > -0.98)
          seam = Math.min(seam, h * Math.abs(v - 0.56 - 0.18 * lateral ** 2))
        seam = Math.min(seam, h * Math.abs(v - 0.786))
      }
      if (seam < 10) {
        const valley = bell(seam / 1.5),
          welt = bell((seam - 3) / 1.55)
        relief += 0.54 * (welt - valley)
        gain += 0.09 * welt - 0.33 * valley
        if (!wool && Math.abs(seam - 4.5) < 0.86 && (x + y) % 5 < 3) {
          dust += 31
          relief += 0.36
        }
      }
      height[i] = relief
      fabric[4 * i] = gain * 128
      fabric[4 * i + 1] = dust + 64
      fabric[4 * i + 2] = panel
      fabric[4 * i + 3] = yarn
    }
  }
  for (let i = 0; i < height.length; i++) {
    const dx = height[i % w ? i - 1 : i + w - 1] - height[(i + 1) % w ? i + 1 : i + 1 - w]
    const dy = height[Math.max(0, i - w)] - height[Math.min(i + w, height.length - 1)]
    const k = 127 / Math.sqrt(1 + dx * dx + dy * dy)
    normal[4 * i] = 128 + k * dx
    normal[4 * i + 1] = 128 + k * dy
    normal[4 * i + 2] = 128 + k
    normal[4 * i + 3] = 255
  }
  return { w, h, wool, fabric, normalMap: bitmap(normal, w, h) }
}

function stripe(part: Panel, v: number, colours: Dye['stripes']) {
  if (!colours) return
  const d = part === 'body' ? Math.abs(v - 0.36) : part === 'sleeve' ? Math.abs(v - 0.76) * 1.25 : 1
  if (d < 0.039) return colours[2]
  if (d < 0.084) return colours[1]
  if (d < 0.098) return colours[0]
}

export function weave(part: Panel) {
  const { w, h, wool, fabric, normalMap } = (fabrics[part] ??= bake(part))
  const diffuse = new Uint8ClampedArray(fabric.length)
  const map = bitmap(new Uint8Array(diffuse.buffer), w, h)
  map.colorSpace = T.SRGBColorSpace
  const base = {
    map,
    normalMap,
    roughness: wool ? 0.91 : 0.83,
    vertexColors: true,
  }
  const material = wool
    ? new T.MeshPhysicalMaterial({ ...base, sheen: 0.29, sheenRoughness: 0.81 })
    : new T.MeshStandardMaterial(base)

  function dye({
    main,
    trim = main,
    panel = main,
    piping = panel,
    knit,
    stripes,
    ribbed,
    grain = 0.83,
    sheen,
  }: Dye) {
    const colours = [main, trim, panel, piping]
    const wales =
      ribbed && part !== 'cuff'
        ? Float32Array.from(
            { length: w },
            (_, x) => 0.085 * Math.cos((tau * x * (part === 'body' ? 88 : 32)) / w),
          )
        : null
    for (let y = 0, i = 0; y < h; y++) {
      const v = y / h
      const band = stripe(part, v, stripes)
      const rib = part === 'body' ? ramp(0.58, 0.4, v) : ramp(0.25, 0.46, v)
      for (let x = 0; x < w; x++, i += 4) {
        const yarn = fabric[i + 3]
        const colour = band ?? (yarn && knit ? knit[yarn] : colours[fabric[i + 2]])
        const gain = (fabric[i] / 128) * (wales ? 1 - rib * wales[x] : 1)
        const dust = fabric[i + 1] - 64
        diffuse[i] = (colour >> 16) * gain + dust
        diffuse[i + 1] = ((colour >> 8) & 255) * gain + dust
        diffuse[i + 2] = (colour & 255) * gain + dust
        diffuse[i + 3] = 255
      }
    }
    if (sheen !== undefined && material instanceof T.MeshPhysicalMaterial) material.sheenColor.setHex(sheen)
    material.normalScale.setScalar(grain)
    map.needsUpdate = true
  }
  return { material, dye }
}
