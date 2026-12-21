// Offline photo projection, in the unposed sculpt's millimetres. The resulting
// images are CC BY-SA 4.0 adaptations of Sciencia58's Hand male 1.jpg with
// Khunou S's CC0 A hand.jpg. See public/hand/CREDITS.txt.
import sharp from 'sharp'

const size = 2560
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(x, hi))
const mix = (a, b, f) => a + (b - a) * f
const bell = (t) => Math.exp(-t * t)
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x))

// y, x and depth of the joint, then the corresponding (x,y) landmarks
// in each photograph, registered independently. The thumb turns sideways.
const tracks = [
  [
    [108, -26, 0, 398, 534, 321, 426],
    [139, -30, 0, 389, 396, 296, 362],
    [164, -32, -2, 388, 304, 272, 303],
    [188, -34, -8, 381, 199, 255, 234],
    [206, -35, -16, 387, 124, 244, 186],
  ],
  [
    [116, -7, 0, 515, 516, 416, 418],
    [142, -6, 0, 512, 389, 410, 347],
    [174, -6, -2, 515, 280, 399, 263],
    [199, -5, -10, 514, 160, 389, 181],
    [222, -4, -20, 516, 91, 389, 116],
  ],
  [
    [110, 14, -1, 606, 538, 511, 435],
    [140, 17, -2, 601, 399, 511, 366],
    [164, 18, -5, 606, 317, 510, 284],
    [188, 20, -14, 604, 207, 515, 210],
    [209, 22, -27, 603, 134, 514, 144],
  ],
  [
    [98, 31, -2, 673, 579, 599, 492],
    [124, 37, -3, 696, 462, 620, 431],
    [145, 41, -8, 713, 398, 629, 367],
    [164, 46, -17, 740, 318, 644, 315],
    [181, 49, -28, 756, 254, 654, 259],
  ],
  [
    [51, -29, -4, 351, 735, 270, 714],
    [73, -42, -5, 267, 638, 222, 624],
    [91, -54, -6, 225, 573, 196, 559],
    [115, -68, -9, 190, 515, 161, 490],
    [136, -75, -17, 161, 429, 133, 429],
  ],
]
const palm = [
  [0, 556, 963, 455, 954],
  [35, 532, 804, 450, 811],
  [72, 517, 674, 454, 654],
  [107, 503, 539, 453, 486],
  [144, 502, 426, 449, 402],
]

function row(rows, y, out) {
  let i = 1
  while (i < rows.length - 1 && rows[i][0] < y) ++i
  const a = rows[i - 1],
    b = rows[i],
    f = clamp((y - a[0]) / (b[0] - a[0]))
  for (let k = 1; k < a.length; k++) out[k] = mix(a[k], b[k], f)
}

async function photograph(data, rotate) {
  const pic = sharp(data).rotate(rotate).resize({ height: 2048 }).removeAlpha()
  const [{ data: rgb, info }, fine, low] = await Promise.all([
    pic.clone().raw().toBuffer({ resolveWithObject: true }),
    pic.clone().blur(2.2).raw().toBuffer(),
    pic.clone().blur(23).raw().toBuffer(),
  ])
  // Separate pores and wrinkles from broad light falloff. Exclude the
  // background and the source nails: those are individual meshes.
  const ref = rotate ? 98 : 197
  return (x, y) => {
    const i = 3 * (Math.round(y * 2) * info.width + Math.round(x * 2))
    const g = rgb[i + 1],
      diff = rgb[i] - g
    const w = smooth((diff - 9) / 21) * smooth((g - (rotate ? 32 : 105)) / 28)
    const crease = clamp(g - low[i + 1], -26, 28)
    const grain = clamp(g - fine[i + 1], -14, 14)
    return w * (grain * 1.24 + crease * 1.12 + clamp(g - ref, -42, 39) * 0.35)
  }
}

// Continuous fields, so islands on opposite sides of a UV cut still match.
function hash(x, y) {
  let a = Math.imul(x, 71424781) ^ Math.imul(y, 12347921)
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d)
  return ((a ^ (a >>> 15)) >>> 0) / 4294967296 - 0.5
}
function noise(x, y, s) {
  x /= s
  y /= s
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(x - i),
    v = smooth(y - j)
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v)
}
function colour(dorsal, ventral) {
  const digit = new Float32Array(7),
    wrist = new Float32Array(5)
  return (out, i, x, y, z) => {
    row(palm, y, wrist)
    let best = Infinity,
      finger = 0
    for (let d = 0; d < 5; d++) {
      row(tracks[d], y, digit)
      const dx = x - digit[1],
        dy = Math.max(0, y - tracks[d].at(-1)[0])
      const distance = dx * dx + dy * dy
      if (distance < best) {
        finger = d
        best = distance
      }
    }
    const path = tracks[finger]
    row(path, y, digit)
    const thumb = finger === 4
    const dx = x - digit[1],
      dz = z - digit[2]
    const along = thumb ? smooth((-x - 37) / 21) * smooth((y - 62) / 29) : smooth((y - path[0][0] + 3) / 25)
    const top = smooth(0.67 + mix((z + 3) * 0.039, (dz - 0.045 * dx) * 0.084, along))
    const last = path[4][0],
      t = smooth((y - path[1][0]) / (last - path[1][0])) * along
    const u = clamp(dx, -10, 10)
    const back = mix(
      dorsal(wrist[1] + 3.74 * x, wrist[2] - 0.22 * x),
      dorsal(digit[3] + u * 3.63, digit[4] + (thumb ? -0.91 : 0.12) * u),
      along,
    )
    const front = mix(
      ventral(wrist[3] + 3.61 * x, wrist[4] + 0.19 * x),
      ventral(digit[5] + u * 3.15, digit[6] + (thumb ? -0.74 : 0.04) * u),
      along,
    )
    const line =
      clamp(mix(front, back, top), -46, 32) *
      (0.36 + 0.37 * smooth((y - 10) / 23) + 0.25 * smooth((y - 46) / 46))
    const a = x + 0.6 * z,
      b = y - 0.23 * z - 0.077 * Math.max(0, 29 - y) ** 2
    const cloud = noise(a, b, 13),
      fleck = noise(a, b, 2.4),
      grit = noise(a, b, 0.37)
    const pore = noise(a + 0.3 * grit, b, 0.155)
    const hot =
      bell((y - path[0][0]) / 10) * bell(dx / 11) +
      along * (bell((y - path[2][0]) / 8) + 0.67 * bell((y - path[3][0]) / 6))
    const blood = hot * top + 0.38 * (1 - top) * t
    // Magnesium carbonate clings to ridges, sides and cuticles, thinning
    // unevenly over the first knuckles. Keep real crease detail underneath.
    const powder = clamp(
      (0.42 * t + 0.15 * along + 0.106 + 0.166 * (1 - top)) *
        (0.86 + 0.48 * cloud + 0.51 * fleck + 0.53 * grit + 0.72 * pore) +
        0.002 * line * along,
      0,
      0.83,
    )
    const pigment = cloud * 12 + fleck * 6 + grit * 7 + pore * 9 + line * 0.88
    const cuff = 1 - 0.32 * (1 - smooth((y - 6) / 12))
    const rgb = out.rgb
    rgb[3 * i] = clamp(
      cuff * mix(178 + 8 * blood + 10 * (1 - top) + pigment, 225 + 0.6 * line, powder),
      0,
      255,
    )
    rgb[3 * i + 1] = clamp(
      cuff * mix(124 - 8 * blood + 9 * (1 - top) + pigment, 224 + 0.7 * line, powder),
      0,
      255,
    )
    rgb[3 * i + 2] = clamp(
      cuff * mix(103 - 3 * blood + 10 * (1 - top) + pigment, 223 + 0.7 * line, powder),
      0,
      255,
    )
    out.height[i] = clamp(133 + line * 1.88 + pore * 46 + grit * 26 + fleck * 13, 16, 248)
  }
}

// Each source UV tile is a separate island. Rasterizing the original (dense)
// faces before reduction retains their joint creases at first-person scale.
export const uv = (u, v) => [u / 12, ((v + 11) * 0.955) / 12]
function rasterize(out, p, shade) {
  const pos = p.getAttribute('POSITION').getArray(),
    tex = p.getAttribute('TEXCOORD_0').getArray()
  const indices = p.getIndices().getArray()
  const at = (k) => uv(tex[k * 2], tex[k * 2 + 1]).map((n) => n * size - 0.5)
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    const [x, y] = at(a),
      [x1, y1] = at(b),
      [x2, y2] = at(c)
    const ax = x1 - x,
      ay = y1 - y,
      bx = x2 - x,
      by = y2 - y
    const det = ax * by - ay * bx
    if (Math.abs(det) < 1e-7) continue
    const l = Math.ceil(Math.min(x, x1, x2)),
      r = Math.max(x, x1, x2),
      h = Math.max(y, y1, y2)
    for (let j = Math.ceil(Math.min(y, y1, y2)); j <= h; j++)
      for (let k = l; k <= r; k++) {
        const f = ((k - x) * by - (j - y) * bx) / det,
          g = (ax * (j - y) - ay * (k - x)) / det
        if (f < 0 || g < 0 || f + g > 1) continue
        const sample = (t) => 1000 * ((1 - f - g) * pos[3 * a + t] + f * pos[3 * b + t] + g * pos[3 * c + t])
        shade(out, j * size + k, sample(0), sample(1), sample(2))
      }
  }
}

function margin({ rgb, height }) {
  const mask = new Uint8Array(height)
  for (let n = 0; n < 9; n++) {
    for (let i = size; i < height.length - size; i++) {
      if (mask[i]) continue
      const j = mask[i - 1]
        ? i - 1
        : mask[i + 1]
          ? i + 1
          : mask[i - size]
            ? i - size
            : mask[i + size]
              ? i + size
              : -1
      if (j < 0) continue
      height[i] = height[j]
      for (let c = 0; c < 3; c++) rgb[3 * i + c] = rgb[3 * j + c]
    }
    mask.set(height)
  }
  for (let i = 0; i < height.length; i++)
    if (!height[i]) {
      height[i] = 128
      rgb[3 * i] = 191
      rgb[3 * i + 1] = 143
      rgb[3 * i + 2] = 124
    }
}

// A reserved strip for the curved nail beds, free edges and lunulae.
export const nailUV = (part, t, h) => [(part - 1 + 0.18 + 0.64 * t) / 3, 0.967 + 0.022 * h]
function nails({ rgb, height }) {
  for (let i = Math.floor(0.959 * size) * size; i < height.length; i++) {
    const x = ((i % size) / size) * 3,
      y = (Math.floor(i / size) / size - 0.967) / 0.022
    const part = Math.floor(x),
      u = (x - part - 0.5) / 0.32
    const fade = clamp(y + 0.22 * bell(u * 1.6) + noise(x, y * 0.018, 0.045) * 0.14)
    const v =
      part === 1
        ? [223, 214, 201]
        : part === 2
          ? [197, 153, 142]
          : [mix(182, 209, fade), mix(121, 159, fade), mix(110, 146, fade)]
    const ridge = hash(Math.floor(x * 770), 2) * 11 + hash(i, 1) * 10
    const shade = 1 - 0.14 * clamp(u * u)
    for (let k = 0; k < 3; k++) rgb[3 * i + k] = v[k] * shade + ridge
    height[i] = 128 + ridge
  }
}

export async function skin(p, back, front) {
  const images = await Promise.all([photograph(back, 90), photograph(front, 0)])
  const out = { rgb: Buffer.alloc(size * size * 3), height: Buffer.alloc(size * size) }
  rasterize(out, p, colour(...images))
  margin(out)
  nails(out)
  const save = (id, pixels, channels) =>
    sharp(pixels, { raw: { width: size, height: size, channels } })
      .webp({ quality: 94, effort: 5, smartSubsample: true })
      .toFile(`public/hand/${id}.webp`)
  await Promise.all([save('skin', out.rgb, 3), save('relief', out.height, 1)])
}
