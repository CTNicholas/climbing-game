import * as T from 'three'

const tau = Math.PI * 2
const clamp = (x: number) => Math.min(1, Math.max(0, x))
const bell = (x: number) => 1 / (1 + x * x)

// Jacquard chart. Each cell is one stitch, including the floats between repeats.
const yarn = [0x335445, 0x233e39, 0xb9a482, 0xe1d4b5, 0xa35937, 0xc8844e, 0x677969]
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

/** Bake colour and matching micro-relief in garment coordinates, once. */
export function weave(part: keyof typeof dimensions) {
  const [w, h] = dimensions[part]
  const wool = part === 'body' || part === 'sleeve' || part === 'cuff'
  const diffuse = new Uint8Array(w * h * 4),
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
      let dye = wool ? yarn[0] : 0x27374c
      let relief = fine * 0.22,
        gain = 1 + fuzz * 0.14 + cloud * 0.12,
        dust = fine * 15
      if (wool) {
        // Heather follows the yarn; chalk collects on raised loops around
        // the cuffs, forearms and the back of the waistband.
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
        // Pairs of knit stitches separated by recessed purl channels. Their
        // pitch matches the physical flutes around the rolled edge.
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
          const cable = Math.cos(stitch * Math.PI + Math.PI * Math.floor(u * (body ? 352 : 128)))
          gain += cable * 0.119 - 0.065
          relief += cable * 0.47
        } else if (body) {
          // The yoke climbs up over the deltoids on the sides of the chest.
          const row = Math.floor(
            (course - 0.333 - 0.046 * lateral ** 2) * 316 + 0.39 * Math.abs(stitch - 0.5) + 0.36 * cloud,
          )
          if (row >= 0 && row < chart.length) {
            const yarnId = Number(chart[row][(Math.floor(u * 352) + 8) % 16])
            dye = yarn[yarnId]
            relief += yarnId > 1 ? 0.27 : 0
            gain *= 1 + 0.06 * fuzz
          }
        }
      } else {
        // Diagonal twill. Reinforced knee panels, chalk and abrasion on high points.
        const twill = Math.sin((x + y * 1.33) * 1.57)
        relief += twill * 0.097
        gain += twill * 0.045
        if (part === 'leg') {
          const outside = clamp(lateral)
          const knee = bell((v - 0.49) / 0.084) * clamp(0.56 + across)
          const wear = knee + outside * (0.7 * bell((v - 0.285) / 0.089) + 0.42 * bell((v - 0.95) / 0.061))
          dust += wear * Math.max(0, 15 + 53 * cloud + 24 * fuzz + fine * 27)
          if (v > 0.38 + 0.025 * lateral && v < 0.61 - 0.023 * lateral) gain *= 0.95
          if (v > 0.949) gain *= 0.85
        } else {
          gain += 0.14 * bell((v - 0.38) * 6)
        }
      }
      // Depressed join between two slightly raised rows of topstitching.
      const centreSeam = part === 'seat'
      let seam = (Math.asin(centreSeam ? Math.abs(lateral) : edge) * w) / tau
      if ((part === 'sleeve' || part === 'cuff') && lateral > 0) seam = w
      if ((part === 'body' && v > 0.635) || (part === 'sleeve' && v > 0.89)) seam = w
      if (part === 'sleeve') seam = Math.min(seam, h * Math.abs(v - 0.12 - 0.021 * across + 0.018 * lateral))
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
      diffuse[4 * i] = Math.min(255, Math.max(0, (dye >> 16) * gain + dust))
      diffuse[4 * i + 1] = Math.min(255, Math.max(0, ((dye >> 8) & 255) * gain + dust))
      diffuse[4 * i + 2] = Math.min(255, Math.max(0, (dye & 255) * gain + dust))
      diffuse[4 * i + 3] = 255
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
  const map = bitmap(diffuse, w, h)
  map.colorSpace = T.SRGBColorSpace
  const base = {
    map,
    normalMap: bitmap(normal, w, h),
    normalScale: new T.Vector2(0.83, 0.83),
    roughness: wool ? 0.91 : 0.83,
    vertexColors: true,
  }
  return wool
    ? new T.MeshPhysicalMaterial({ ...base, sheen: 0.29, sheenColor: 0xb3c8bf, sheenRoughness: 0.81 })
    : new T.MeshStandardMaterial(base)
}
