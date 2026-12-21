// All distances in metres. The texture gets most of its samples in the first
// 2 km. The coarser geometry takes every sixth sample of the same grid.
export const stride = 6,
  cells = 512
const n = cells * stride + 1
const axis = Float32Array.from({ length: n }, (_, i) => {
  const t = (2 * i) / (n - 1) - 1
  return t * (3200 + 5200 * Math.abs(t) ** 9)
})
const clamp = (x) => Math.max(0, Math.min(1, x))
const blend = (a, b, t) => a + t * (b - a)
const smooth = (t) => t * t * (3 - 2 * t)
const ramp = (a, b, t) => smooth(clamp((t - a) / (b - a)))
const byte = (v) => Math.max(0, Math.min(255, Math.round(v)))

export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

const dice = random(37286)
const values = Float32Array.from({ length: 512 ** 2 }, () => dice() * 2 - 1)
export function noise(x, z) {
  const ix = Math.floor(x),
    iz = Math.floor(z)
  const a = (iz & 511) << 9,
    b = ((iz + 1) & 511) << 9
  const c = ix & 511,
    d = (ix + 1) & 511,
    t = smooth(x - ix)
  return blend(blend(values[a + c], values[a + d], t), blend(values[b + c], values[b + d], t), smooth(z - iz))
}

function grid(m) {
  let lo = 0,
    hi = n - 1
  while (hi - lo > 1) {
    const i = (lo + hi) >> 1
    if (axis[i] < m) lo = i
    else hi = i
  }
  return lo + (m - axis[lo]) / (axis[hi] - axis[lo])
}

// Aim west through the opening beside the local cliff. Inverse transforms:
// east = c*x + s*z, south = 245 - s*x + c*z.
const c = Math.cos(Math.PI / 5),
  s = Math.sin(Math.PI / 5)

// Art-directed watercourse through low points in the DEM. A narrow, continuous
// beach and a graded bed keep the water from climbing the talus at tight bends.
function merced() {
  const points = [
    [-5900, 1220, 1050],
    [-4980, 1030, 1090],
    [-4510, 945, 1120],
    [-4080, 1100, 1150],
    [-3750, 1140, 1167],
    [-3350, 1145, 1173],
    [-3100, 1245, 1176],
    [-2770, 1190, 1178],
    [-2540, 1330, 1180],
    [-2310, 1380, 1181],
    [-2210, 1310, 1182],
    [-2160, 1170, 1183],
    [-2030, 1120, 1184],
    [-1910, 1150, 1185],
    [-1780, 1080, 1187],
    [-1660, 1110, 1188],
    [-1540, 1195, 1189],
    [-1430, 1120, 1190],
    [-1400, 975, 1191],
    [-1310, 890, 1192],
    [-1190, 905, 1194],
    [-1130, 850, 1195],
    [-1030, 780, 1197],
    [-890, 805, 1199],
    [-790, 747, 1201],
    [-600, 785, 1204],
    [-405, 650, 1205],
    [-220, 595, 1205],
    [20, 505, 1205],
    [135, 485, 1205],
    [255, 575, 1205],
    [410, 585, 1205],
    [485, 485, 1205],
    [645, 435, 1205],
    [755, 245, 1205],
    [900, 165, 1205],
    [1110, 165, 1205],
    [1240, 119, 1206],
    [1420, 300, 1206],
    [1530, 315, 1207],
    [1700, 205, 1207],
    [1900, 290, 1207],
    [2080, 35, 1207],
    [2240, 20, 1207],
    [2410, -185, 1207],
    [2350, -340, 1207],
    [2500, -560, 1207],
    [2570, -840, 1207],
    [2800, -1030, 1207],
    [2950, -1000, 1207],
    [3370, -1330, 1208],
    [3720, -1470, 1209],
    [3980, -1750, 1210],
    [4400, -2060, 1210],
    [5060, -1830, 1211],
    [5900, -1650, 1214],
  ]
  const bank = new Float32Array(n * n).fill(500)
  const bed = new Float32Array(n * n)
  for (let q = 1; q < points.length - 2; q++) {
    const [a, b, d, e] = points.slice(q - 1, q + 3)
    const segments = Math.ceil(Math.hypot(d[0] - b[0], d[1] - b[1]) / 3)
    for (let p = 0; p < segments; ++p) {
      const t = p / segments
      const spline = (k) =>
        b[k] + (d[k] - b[k]) * smooth(t) + 0.5 * t * (1 - t) * ((d[k] - a[k]) * (1 - t) - (e[k] - b[k]) * t)
      const east = spline(0),
        south = spline(1) - 245
      const x = c * east - s * south,
        z = s * east + c * south
      const width = 21 + 6 * noise(east / 150, south / 150) + 3 * noise(east / 41, south / 41)
      const h = blend(b[2], d[2], t) - 1805
      const x0 = Math.floor(grid(x - 95)),
        x1 = Math.ceil(grid(x + 95))
      const z0 = Math.floor(grid(z - 95)),
        z1 = Math.ceil(grid(z + 95))
      for (let j = z0; j <= z1; j++) {
        for (let i = x0; i <= x1; i++) {
          const k = i + j * n
          const dist = Math.sqrt((axis[i] - x) ** 2 + (axis[j] - z) ** 2) - width
          if (dist < bank[k]) {
            bank[k] = dist
            bed[k] = h
          }
        }
      }
    }
  }
  return { bank, bed }
}

// March once from the sunward corner, propagating the height of the highest
// occluder along the game's (-.48, .77, .42) light vector on a non-linear grid.
function sunHorizon(height) {
  const occluder = height.slice()
  for (let j = n - 2; j >= 0; j--) {
    const dz = (axis[j + 1] - axis[j]) / 0.42
    for (let i = 1; i < n; i++) {
      const k = j * n + i,
        dx = (axis[i] - axis[i - 1]) / 0.48
      const hit =
        dx < dz
          ? blend(occluder[k - 1], occluder[k - 1 + n], dx / dz)
          : blend(occluder[k + n], occluder[k - 1 + n], dz / dx)
      occluder[k] = Math.max(height[k], hit - 0.77 * Math.min(dx, dz))
    }
  }
  return occluder
}

function relief(dem, bank, bed) {
  const height = new Float32Array(n * n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = axis[i],
        z = axis[j],
        k = i + j * n
      const east = c * x + s * z,
        south = 245 - s * x + c * z
      const radius = Math.sqrt(x * x + z * z)
      const rough = noise(x / 13, z / 13)
      let h = dem(east + 3.2 * rough, south + 3 * noise(x / 22, z / 22))
      if (!Number.isFinite(h) || h < 500 || h > 3600) throw new Error(`Bad elevation: ${h}`)
      h -= 1805
      h += ramp(-580, -420, h) * (6 * noise(x / 27, z / 23) + 1.6 * rough)
      // An apron below the playable wall, with a generous margin for crowns.
      h = blend(Math.min(-598.5, h), h, ramp(390, 655 + 85 * noise(x / 144, z / 144), radius))
      if (bank[k] < 65) h = blend(bed[k] + Math.max(0, bank[k]) * 0.065, h, ramp(3, 65, bank[k]))
      height[k] = h
    }
  }
  return height
}

// Barycentric height on the actual rendered mesh; essential for trees on talus.
function rootHeight(height, u, v, east, south) {
  const i = Math.floor(u / stride) * stride,
    j = Math.floor(v / stride) * stride
  const p = i + j * n
  const a = height[p],
    b = height[p + stride],
    d = height[p + n * stride],
    e = height[p + (n + 1) * stride]
  const x = (east - axis[i]) / (axis[i + stride] - axis[i])
  const z = (south - axis[j]) / (axis[j + stride] - axis[j])
  return x + z < 1 ? a + x * (b - a) + z * (d - a) : e + (1 - z) * (b - e) + (1 - x) * (d - e)
}

function forestMask(height, bank) {
  const mask = new Uint8Array(n * n)
  for (let j = 1; j < n - 1; j++) {
    for (let i = 1; i < n - 1; i++) {
      const x = axis[i],
        z = axis[j],
        k = i + n * j
      const dx = (height[k + 1] - height[k - 1]) / (axis[i + 1] - axis[i - 1])
      const dz = (height[k + n] - height[k - n]) / (axis[j + 1] - axis[j - 1])
      const slope = Math.sqrt(dx * dx + dz * dz)
      const stand = noise(x / 170, z / 170) + 0.5 * noise(x / 62, z / 62) + 0.3 * noise(x / 14, z / 14)
      const meadow = Math.min(
        ((x - 290) / 240) ** 2 + ((z - 430) / 128) ** 2,
        ((x + 2050) / 175) ** 2 + ((z + 180) / 80) ** 2,
        ((x - 1270) / 112) ** 2 + ((z - 780) / 240) ** 2,
      )
      const floodplain = bank[k] < 35 ? ramp(0, 11 + 8 * noise(x / 35, z / 29), bank[k]) : 1
      const density =
        floodplain *
        ramp(0.21, 1.49, meadow - stand * 0.82) *
        ramp(1.22, 0.51, slope - 0.21 * stand) *
        ramp(-0.96, -0.09, stand - Math.max(0, height[k] + 540) / 2360)
      mask[k] = byte(255 * density)
    }
  }
  return mask
}

// A soft foot of ambient shade plus the projected conifer crown. Stop the
// shadow at steep drops instead of drawing a dark streak across the river.
function shadow(shade, height, x, y, z, h, width, direct) {
  const i0 = Math.floor(grid(x - 1.2 * width)),
    i1 = Math.ceil(grid(x + 0.63 * h + 1.2 * width))
  const j0 = Math.floor(grid(z - 0.55 * h - 1.2 * width)),
    j1 = Math.ceil(grid(z + 1.2 * width))
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const k = j * n + i,
        dx = axis[i] - x,
        dz = axis[j] - z
      const transverse = (dx * 0.66 + dz * 0.75) / width
      const along = (dx * 0.75 - dz * 0.66 + (height[k] - y) * 0.83) / h
      const sun = clamp(1.35 - 4.4 * transverse ** 2 - 6 * (along - 0.43) ** 2)
      const root = clamp(1 - (dx ** 2 + dz ** 2) / (width * width * 0.85))
      shade[k] = Math.min(235, shade[k] + Math.round(98 * root + 145 * sun * direct))
    }
  }
}

function forest(height, mask, horizon, bank) {
  const rand = random(9953),
    trees = []
  const shade = new Uint8Array(n * n)
  const step = 8.8
  for (let a = -4000; a < 4000; a += step) {
    for (let b = -4000; b < 4000; b += step) {
      // Overlapping jitter cells, small groups of young trees below older
      // stands and correlated changes in species colour across drainages.
      const x = a + step * (rand() - 0.5) * 2.1,
        z = b + step * (rand() - 0.5) * 2.1,
        r = Math.hypot(x, z)
      if (r > 3650) continue
      const u = grid(x),
        v = grid(z),
        k = Math.round(u) + n * Math.round(v)
      const distant = ramp(1380, 3650, r)
      if (rand() > (mask[k] / 255) * (1 - distant ** 0.82)) continue
      const y = rootHeight(height, u, v, x, z)
      const oak = y < -500 && rand() < (bank[k] < 60 ? 0.43 : 0.075)
      const age = rand() ** 1.12,
        grove = noise(x / 54, z / 54),
        soil = noise(x / 164, z / 153)
      let h =
        (oak ? 11 + 14 * age : 12 + 29 * age + 9 * grove + 5 * soil) *
        (1 - 0.36 * ramp(-520, 320, y)) *
        (1 + 0.27 * distant)
      if (r < 400) h = Math.min(h, -562 - y)
      if (h < 6) continue
      const width = (oak ? 0.92 : 0.3) * h * (0.72 + 0.57 * rand() + distant * 0.45)
      const direct = ramp(0, 15, y + 0.9 * h - horizon[k])
      const species = oak ? 6 + Math.floor(rand() * 2) : Math.floor(rand() * 6)
      const light = (0.69 + 0.49 * age + 0.23 * soil + (rand() - 0.5) * 0.48) * (0.4 + 0.6 * direct)
      const warm = 0.18 * grove + 0.12 * soil + 0.4 * (rand() - 0.5) + (oak ? 0.18 : 0)
      const tint = [light * (1.08 + warm), light * 0.94, light * (0.89 - warm * 0.72 + 0.55 * (1 - direct))]
      trees.push({ x, y: y - 0.55, z, h, width, species, tint, distance: Math.hypot(x, y, z) })
      shadow(shade, height, x, y, z, h, width, direct)
    }
  }
  trees.sort((a, b) => a.distance - b.distance)
  return { trees, shade }
}

function paint(height, bank, mask, horizon, shade) {
  const pixels = Buffer.alloc(n * n * 3)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        x = axis[i],
        z = axis[j],
        h = height[k]
      const ix = Math.max(1, Math.min(n - 2, i)),
        iz = Math.max(1, Math.min(n - 2, j))
      const sx = axis[ix + 1] - axis[ix - 1],
        sz = axis[iz + 1] - axis[iz - 1]
      const dx = (height[j * n + ix + 1] - height[j * n + ix - 1]) / sx
      const dz = (height[(iz + 1) * n + i] - height[(iz - 1) * n + i]) / sz
      const slope = Math.sqrt(dx * dx + dz * dz)
      const day = ramp(6, 0, horizon[k] - h)
      const sun = day * clamp((0.48 * dx + 0.77 - 0.42 * dz) / Math.sqrt(1 + slope * slope))
      let occlusion = 0
      for (let d = 4; d <= 64 && i >= d && j >= d && i < n - d && j < n - d; d *= 4) {
        const basin =
          (height[k - d] + height[k + d] - 2 * h) / sx + (height[k - d * n] + height[k + d * n] - 2 * h) / sz
        occlusion += clamp(basin / d) * 0.14
      }
      const grain = noise(x * 0.43, z * 0.39)
      const broken = noise(x / 12, z / 12) * 0.63 + grain * 0.37
      const macro = noise(x / 109, z / 133) + 0.55 * noise(x / 35, z / 41)
      const grove = mask[k] / 255
      const slab = ramp(0.29, 1.15, slope + broken * 0.36 + Math.max(0, h + 575) * 0.0005)
      const seam = Math.abs(noise(x / 31 + h / 201, z / 30 - h / 280) + broken * 0.3)
      const streak = 1 - 0.25 * ramp(0.2, 0.015, seam)
      const granite = (172 + 23 * macro + 44 * broken) * streak
      const meadow = 126 + 22 * macro + 26 * broken
      const wood = 60 + 9 * macro + 20 * broken + ramp(1450, 3000, Math.hypot(x, z)) * 18
      // Warm meadows, iron-stained granite, patchy dark conifers. The ground
      // beneath the instanced canopy gradually becomes baked forest in the far field.
      let red = blend(blend(meadow, granite + 9, slab), wood * 0.87, grove)
      let green = blend(blend(meadow * 0.94, granite + 2, slab), wood * 1.09, grove)
      let blue = blend(blend(meadow * 0.67, granite - 7, slab), wood * 0.77, grove)
      const beach = ramp(9, 0, bank[k] + broken * 9 + macro * 11)
      red = blend(red, 172 + 30 * broken, beach)
      green = blend(green, 161 + 26 * broken, beach)
      blue = blend(blue, 135 + 22 * broken, beach)
      const indirect = (1 - occlusion) * (1 - shade[k] / 460)
      red *= (0.466 + 0.64 * sun) * indirect
      green *= (0.522 + 0.54 * sun) * indirect
      blue *= (0.615 + 0.4 * sun) * indirect
      if (bank[k] < 4) {
        const wet = ramp(1.6, -1.6, bank[k] + broken * 4.5)
        const depth = ramp(0, -11, bank[k] + broken * 4)
        const reflection = ramp(-0.49, 0.73, noise(x / 152, z / 87) + 0.2 * noise(x / 18, z / 9))
        const glint =
          (35 + 82 * reflection + 18 * grain) *
          (1 - shade[k] / 445) *
          (0.7 + 0.3 * day) *
          (0.61 + 0.39 * depth)
        red = blend(red, 31 + glint + (1 - depth) * 14, wet)
        green = blend(green, 59 + glint, wet)
        blue = blend(blue, 60 + glint * 1.07 - (1 - depth) * 12, wet)
      }
      pixels[3 * k] = byte(red)
      pixels[3 * k + 1] = byte(green)
      pixels[3 * k + 2] = byte(blue)
    }
  }
  return pixels
}

// The camera never leaves the pitch. Reject a cell only if a whole cross-
// section of the sight cone (from anywhere in a ±24 m box to anywhere on
// that cell) is BELOW the terrain. Sampling fewer sections misses some
// occluders, but can never make a visible ridge or treetop disappear.
function visibility(positions, mesh, trees) {
  const row = cells + 1
  function blocked(x, z, radius, top) {
    if (Math.abs(x) + Math.abs(z) < 440) return false
    sections: for (let step = 4; step < 20; step++) {
      const t = step / 20,
        r = blend(24, radius, t) + 1
      const limit = 16 * (blend(24, top, t) + 1)
      const i0 = Math.floor(grid(t * x - r) / stride),
        i1 = Math.ceil(grid(t * x + r) / stride)
      const j0 = Math.floor(grid(t * z - r) / stride),
        j1 = Math.ceil(grid(t * z + r) / stride)
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (mesh[j * row + i] <= limit) continue sections
        }
      }
      return true
    }
    return false
  }
  const hidden = new Uint8Array((cells * cells) / 8)
  let triangles = 0
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const a = j * row + i,
        b = a + row,
        k = j * cells + i
      const top = Math.max(mesh[a], mesh[a + 1], mesh[b], mesh[b + 1]) / 16
      const x = (positions[i] + positions[i + 1]) * 0.5,
        z = (positions[j] + positions[j + 1]) * 0.5
      const radius = Math.max(positions[i + 1] - x, positions[j + 1] - z)
      if (blocked(x, z, radius, top)) hidden[k >> 3] |= 1 << (k & 7)
      else triangles += 2
    }
  }
  const visible = trees.filter(({ x, y, z, h }) => !blocked(x, z, 1.5 * h, y + 2 * h))
  return { trees: visible, hidden, triangles }
}

export function landscape(dem) {
  const { bank, bed } = merced()
  const height = relief(dem, bank, bed)
  const horizon = sunHorizon(height)
  const mask = forestMask(height, bank)
  const { trees, shade } = forest(height, mask, horizon, bank)
  const rgb = paint(height, bank, mask, horizon, shade)
  const positions = axis.filter((_, i) => i % stride === 0)
  const mesh = new Int16Array(positions.length ** 2)
  for (let j = 0; j <= cells; j++) {
    for (let i = 0; i <= cells; i++) {
      mesh[j * (cells + 1) + i] = Math.round(16 * height[(j * n + i) * stride])
    }
  }
  return { rgb, n, positions, mesh, ...visibility(positions, mesh, trees) }
}
