import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshLambertMaterial,
} from 'three'
import { clamp, mix } from '../../core/math'
import type { Granite } from './geology'

const split = -0.48
const upper = 2.98
const lower = 1.61
const bands = [
  [upper, 5.4],
  [lower, upper],
  [-0.65, lower],
]

export function areaAt(x: number, y: number): number {
  return (y >= upper ? 0 : y < lower ? 4 : 2) + (x < split ? 0 : 1)
}

function within(area: number, x: number, y: number) {
  const [bottom, top] = bands[area >> 1]
  return y > bottom + 0.024 && y < top - 0.024 && (area % 2 ? x > split + 0.02 : x < split - 0.02)
}

type Terrain = Pick<Granite, 'height' | 'contact'>
type Height = Terrain['height']
type Random = () => number
type Site = { x: number; y: number; rank: number; bank: boolean }
type Notch = {
  x: number
  y: number
  nx: number
  ny: number
  floor: number
  rise: number
  fold: number
  joint: boolean
}
type Pocket = {
  root: number
  stride: number
  start: number
  end: number
  depth: number
  back: number
  notches: Notch[]
}
type Spot = { x: number; y: number; z: number }
type Soil = { spots: (Spot & { tint: number[] })[]; crown: number }

const lip = 0.006
const wide = 0.007
const bearings = [
  [0, 1],
  [0.54, 0.84],
  [-0.54, 0.84],
  [0.94, 0.34],
  [-0.94, 0.34],
]

function meet(rock: (s: number) => number, level: number, way: number) {
  let open = 0
  let solid = 0.024
  for (let s = 0.003; s < 0.024; s += 0.003) {
    if (rock(way * s) >= level) {
      solid = s
      break
    }
    open = s
  }
  for (let i = 0; i < 3; i++) {
    const middle = (open + solid) / 2
    if (rock(way * middle) < level) open = middle
    else solid = middle
  }
  return way * solid
}

function notch(h: Height, x: number, y: number, nx: number, ny: number, pace = 0.004): Notch | null {
  const z = Array.from({ length: 13 }, (_, i) => h(x + (i - 6) * pace * nx, y + (i - 6) * pace * ny))
  let at = 0
  let fold = 0.004
  for (let i = 4; i < 9; i++) {
    const turn = z[i - 2] + z[i + 2] - 2 * z[i]
    if (turn <= fold) continue
    fold = turn
    at = i
  }
  if (!at) return null
  const floor = z[at]
  const below = Math.max(...z.slice(at - 4, at)) - floor
  const above = Math.max(...z.slice(at + 1, at + 5)) - floor
  const joint = above > lip
  if (ny < 0.8 && pace < wide && below > lip !== joint) return notch(h, x, y, nx, ny, wide)
  const backed = Math.min(z[at + 1], z[at + 2] + 0.004) > floor - 0.005
  if (below < lip || (joint ? Math.min(below, above) > 0.07 : ny < 0.8 || !backed)) return null
  const inner = (at - 6) * pace
  const rock = (s: number) => h(x + (inner + s) * nx, y + (inner + s) * ny)
  const front = meet(rock, floor + 0.0025, -1)
  const shift = inner + (joint ? (front + meet(rock, floor + 0.0025, 1)) / 2 : front + 0.0006)
  const rise = joint ? Math.min(below, above) : below
  return { x: x + shift * nx, y: y + shift * ny, nx, ny, floor, rise, fold, joint }
}

function bed(wall: Terrain, notch: Notch, bank: boolean, heft: number, room: number) {
  const { x, y, nx, ny, floor, rise, joint } = notch
  const depth = Math.min(heft * clamp(0.7 * rise, 0.0055, 0.016), 0.72 * rise, 0.0012 + 1.1 * room)
  const rock = (s: number) => wall.height(x + s * nx, y + s * ny)
  if (!joint && (rise < 0.0095 || rock(-depth) < floor + depth)) return null
  if ([0.02, 0.035, 0.05].some((up) => wall.height(x, y + up) > floor + depth + 0.01)) return null
  if (bank) return { depth, back: 0 }
  const clear = (s: number) => wall.contact(x + s * nx, y + s * ny, false).purchase < 0.81
  if (joint) {
    const edge = [-1, 1].map((way) => meet(rock, floor + depth, way) + 0.0012 * way).find(clear)
    return edge === undefined ? null : { depth, back: edge }
  }
  const reach = [0.004, 0.007, 0.01, 0.013].filter((s) => s < depth)
  if (!clear(reach[reach.length - 1] + 0.004)) return null
  const back = reach.find((s) => clear(s) && clear(s + 0.004))
  return back === undefined ? null : { depth, back }
}

function settle(h: Height, site: Site): Notch | null {
  const x = site.x
  let y = site.y
  let [nx, ny] = bearings[0]
  const turn = (y: number, u: number, v: number) =>
    h(x + 0.012 * u, y + 0.012 * v) + h(x - 0.012 * u, y - 0.012 * v) - 2 * h(x, y)
  let fold = turn(y, nx, ny)
  for (const down of [0.006, 0.012]) {
    const next = turn(site.y - down, nx, ny)
    if (next < fold) continue
    fold = next
    y = site.y - down
  }
  for (const [u, v] of bearings) {
    const next = turn(y, u, v)
    if (next < fold * 1.15) continue
    fold = next
    nx = u
    ny = v
  }
  return notch(h, x, y, nx, ny)
}

function follow(
  wall: Terrain,
  area: number,
  first: Notch,
  bank: boolean,
  stride: number,
  span: number,
  [, tilt, shallow]: number[],
  random: Random,
): Pocket | null {
  const notches = [first]
  for (const way of [-1, 1]) {
    let at = first
    let tx = way * first.ny
    let ty = -way * first.nx
    for (let i = 2 + Math.floor(span * random()); i > 0; i--) {
      const next = notch(wall.height, at.x + stride * tx, at.y + stride * ty, -way * ty, way * tx)
      if (!next || !within(area, next.x, next.y) || Math.abs(next.floor - at.floor) > 0.012) break
      const dx = next.x - at.x
      const dy = next.y - at.y
      const step = Math.hypot(dx, dy)
      if (step > 0.015 || (!next.joint && Math.abs(dy) > tilt * Math.abs(dx))) break
      tx = mix(tx, dx / step, 0.5)
      ty = mix(ty, dy / step, 0.5)
      const length = Math.hypot(tx, ty)
      tx /= length
      ty /= length
      if (way > 0) notches.push(next)
      else notches.unshift(next)
      at = next
    }
  }
  const last = notches.length - 1
  const [start, end] = [-1, 1].map((way) => {
    const { x, y, nx, ny, floor } = notches[way < 0 ? 0 : last]
    let reach = way * stride
    while (reach && Math.abs(wall.height(x + reach * ny, y - reach * nx) - floor) > 0.01)
      reach = Math.abs(reach) > 0.002 ? reach / 2 : 0
    return reach
  })
  const heft = 0.84 + 0.32 * random()
  let pocket: Pocket | null = null
  let best = 0
  for (let i = 1; i < last; i++) {
    const { rise, fold } = notches[i]
    const size = Math.min(rise, fold) * (1 - 3 * (i / last - 0.5) ** 2) * (0.8 + 0.4 * random())
    const room = Math.min(i * stride - start, (last - i) * stride + end)
    const rest = size > best && fold >= shallow && bed(wall, notches[i], bank, heft, room)
    if (!rest) continue
    best = size
    pocket = { ...rest, root: i, stride, start, end, notches }
  }
  return pocket
}

const rows = [0, 0.2, 0.42, 0.66, 0.86, 1]

function held(h: Height, x: number, y: number, z: number) {
  const rock = (dx: number, dy: number) =>
    [0.25, 0.5, 0.75, 1].some((t) => h(x + t * dx, y + t * dy) > z - 0.003)
  return rock(0, -0.023) || (rock(-0.027, 0) && rock(0.027, 0))
}

function catches(h: Height, { x, y, z }: Spot) {
  const rock = h(x, y)
  const step = h(x, y - 0.016) - rock
  const seam = Math.min(h(x - 0.026, y), h(x + 0.026, y)) - rock
  return z > rock && ((step > 0.0095 && step + h(x, y + 0.016) - rock > 0.0045) || seam > 0.0065)
}

const samples = [
  [0.34, 0.33, 0.33],
  [0.6, 0.2, 0.2],
  [0.2, 0.6, 0.2],
  [0.2, 0.2, 0.6],
]

function settles(h: Height, spots: Spot[], lifts: number[]) {
  const steps = ({ x, y, z }: Spot) => z < h(x, y) && h(x, y - 0.012) - h(x, y + 0.012) > 0.0035
  if (!spots.some((spot) => catches(h, spot)) || !spots.some(steps)) return false
  const dx = spots[spots.length - 4].x - spots[2].x
  const dy = spots[spots.length - 4].y - spots[2].y
  const length = Math.hypot(dx, dy)
  const shown: { along: number; cover: number }[] = []
  for (let n = 7; n < spots.length; n++) {
    if (n % 6 === 0) continue
    const i = Math.floor(n / 6)
    const most = Math.min(Math.max(lifts[i - 1], lifts[i]) + 0.008, 0.022)
    const near = spots[n - 7]
    const far = spots[n]
    for (const side of [spots[n - 1], spots[n - 6]]) {
      const turn = (side.x - near.x) * (far.y - near.y) - (side.y - near.y) * (far.x - near.x)
      if (side === spots[n - 1] ? turn < 0 : turn > 0) return false
      for (const [a, b, c] of samples) {
        const at = (k: keyof Spot) => a * near[k] + b * side[k] + c * far[k]
        const x = at('x')
        const y = at('y')
        const z = at('z')
        const cover = z - h(x, y)
        if (cover > most || (cover > 0.003 && !held(h, x, y, z))) return false
        if (cover > 0.0005) shown.push({ along: (x * dx + y * dy) / length, cover })
      }
    }
  }
  const start = Math.min(...shown.map(({ along }) => along))
  const end = Math.max(...shown.map(({ along }) => along))
  return shown.every(({ along, cover }) => cover < 0.01 + 1.4 * Math.min(along - start, end - along))
}

function heap(h: Height, pocket: Pocket, random: Random): Soil | null {
  const { root, stride, start, end, depth, back, notches } = pocket
  const last = notches.length + 1
  const slope = 0.52 + 0.3 * random()
  const dry = 0.7 * random()
  const spots: Soil['spots'] = []
  const lifts: number[] = []
  let crown = 0
  let thickest = 0.004
  for (let i = 0; i <= last; i++) {
    const cap = i === 0 || i === last
    const { x, y, nx, ny, floor, rise, joint } = notches[clamp(i - 1, 0, last - 2)]
    const u = (i - 1 - root) / (i - 1 < root ? root + 1 : last - 1 - root)
    const rock = (s: number) => h(x + s * nx, y + s * ny)
    const swell = depth * (1 - Math.abs(u) ** 1.4)
    const room = Math.min((i - 1) * stride - start, (last - 1 - i) * stride + end)
    const lift = Math.min(swell * (u ? 0.42 + 0.92 * random() : 1), 0.72 * rise, 0.0012 + 1.1 * room)
    const level = floor + lift
    lifts.push(lift)
    const reach = cap ? (i ? end : start) : 0
    const toe = cap ? -0.0005 : meet(rock, level, -1) - 0.0012
    const rest = lift * slope * (0.65 + 0.65 * random()) + 0.0015
    const crest = back && !u ? back + (rest > back + 0.002 ? 0.004 : 0) : rest
    const brow = cap ? 0.0005 : joint ? meet(rock, level, 1) + 0.0012 : crest
    const heel = joint ? level : rock(brow) - 0.0015
    const mound = lift * (joint ? 0.12 : 0.2 + 0.3 * random()) + 0.0024 * Math.exp(-((u / 0.34) ** 2))
    for (const v of rows) {
      const s = mix(toe, brow, v)
      const px = x + s * nx + reach * ny
      const py = y + s * ny - reach * nx
      const stone = h(px, py)
      const swelling = 4 * v * (1 - v)
      const clump = (random() - 0.5) * 0.0028 * swelling
      const z = cap ? Math.min(stone, floor) - 0.0025 : mix(level - 0.001, heel, v) + mound * swelling + clump
      const cover = z - stone
      const damp = clamp(dry + 0.36 * random() - 0.2 * (1 - v))
      const tone = (0.62 + 0.56 * random()) * (0.66 + 0.34 * swelling)
      if (!u && cover > thickest) {
        thickest = cover
        crown = v
      }
      const tint = [
        tone * mix(0.048, 0.11, damp),
        tone * mix(0.036, 0.084, damp),
        tone * mix(0.026, 0.061, damp),
        clamp(0.5 + cover / 0.006),
      ]
      spots.push({ x: px, y: py, z, tint })
    }
  }
  return crown && settles(h, spots, lifts) ? { spots, crown } : null
}

function survey(h: Height, area: number, keen: number, random: Random) {
  const [bottom, top] = bands[area >> 1]
  const [start, end] = area % 2 ? [split + 0.11, 2.3 + 0.65 * keen] : [-2.42 - 0.65 * keen, split - 0.11]
  const fine = 1 + keen
  const dx = 0.026
  const dy = 0.016 / fine
  const left = start - 0.052 - dx * random()
  const foot = bottom + 0.034 - dy * random()
  const z = Array.from({ length: Math.ceil((end - left + 0.052) / dx) }, (_, i) =>
    Array.from({ length: Math.ceil((top - foot - 0.06) / dy) }, (_, j) => h(left + i * dx, foot + j * dy)),
  )
  const sites: Site[] = []
  for (let i = 2; i < z.length - 2; i++) {
    for (let j = fine; j < z[i].length - 3 * fine; j++) {
      const over = (across: number, up: number) => z[i + across][j + up * fine] - z[i][j]
      const step = over(0, -1)
      const back = over(0, 1)
      const seam = Math.min(over(-1, 0), over(1, 0))
      if (step > 0.22 || back > 0.014 || over(0, 3) > 0.014 + 0.008 * keen) continue
      const leans = step > 0.002 && step - back > 0.005
      const ledge = step > 0.0095 - 0.002 * keen && step + back > 0.005 - 0.002 * keen
      if (!(leans && (ledge || seam > 0.007)) && seam < 0.012) continue
      const x = left + i * dx
      const y = foot + j * dy
      if (Math.max(...[-0.012, 0.012].map((s) => Math.abs(h(x + s, y) - z[i][j]))) > 0.024) continue
      const bank = x < -1.81 || x > 1.31
      const depth = clamp(Math.max(step, seam), 0.01, 0.027)
      const size = bank ? depth : Math.min(depth, 0.036 - depth)
      const beside = Math.max(...[-1, 1].map((way) => Math.min(0, over(2 * way, 0)) - over(way, 0)))
      const crack = clamp(Math.max(seam, beside), 0, 0.014)
      sites.push({ x, y, rank: size + 2.5 * crack + 0.018 * random(), bank })
    }
  }
  return sites
}

const rounds = [
  [0.16, 0.75, 0.007],
  [0.13, 0.75, 0.007],
  [0.1, 0.85, 0.006],
  [0.08, 1, 0.005],
  [0.065, 1, 0.005],
  [0.055, 1.2, 0.004],
  [0.045, 1.2, 0.004],
]

function pockets(wall: Terrain, area: number, random: Random) {
  const h = wall.height
  const found: { x: number; y: number; bank: boolean; pocket: Pocket; soil: Soil }[] = []
  let sites = survey(h, area, 0, random)
  let later: Site[] = []
  const span = clamp(Math.floor(sites.length / 14), 1, 6)
  const meets = (a: Pocket, b: Pocket) =>
    a.notches.some((m) => b.notches.some((n) => (m.x - n.x) ** 2 + (m.y - n.y) ** 2 < 0.024 ** 2))
  const banked = ({ bank }: { bank: boolean }) => bank
  const onLine = ({ x }: { x: number }) => x > -1.65 && x < 0.85
  const pick = (round: number[], match: (site: Site) => boolean) => {
    for (let i = 0; i < sites.length; i++) {
      const site = sites[i]
      if (!match(site)) continue
      sites.splice(i--, 1)
      if (found.some((p) => (p.x - site.x) ** 2 + (p.y - site.y) ** 2 < round[0] ** 2)) {
        later.push(site)
        continue
      }
      const first = settle(h, site)
      if (!first || !within(area, first.x, first.y) || !bed(wall, first, site.bank, 1, 1)) continue
      let open = false
      for (const stride of [0.008, 0.005]) {
        const pocket = follow(wall, area, first, site.bank, stride, span, round, random)
        if (!pocket || found.some((other) => meets(other.pocket, pocket))) continue
        const soil = heap(h, pocket, random)
        open = true
        if (!soil) continue
        const { x, y } = pocket.notches[pocket.root]
        found.push({ x, y, bank: site.bank, pocket, soil })
        return true
      }
      if (!open) later.push(site)
    }
    return false
  }
  for (const round of rounds) {
    if (found.length > 11 && found.some(banked) && found.some(onLine)) break
    if (round === rounds[2])
      for (const site of survey(h, area, 1, random))
        sites.push(...[0, -0.009, 0.009].map((aside) => ({ ...site, x: site.x + aside })))
    sites = [...sites, ...later].sort((a, b) => b.rank - a.rank)
    later = []
    if (!found.some(banked)) pick(round, banked)
    if (!found.some(onLine)) pick(round, onLine)
    while (found.length < 12) {
      const bank = found.length % 3 === 1
      if (!pick(round, (site) => site.bank === bank) && !pick(round, () => true)) break
    }
  }
  return found
}

const levels = [0, 0.27, 0.57, 0.84, 1]
const leaf = [0.62, 1, 0.8, 0.42, 0]
const stalk = [0.36, 0.32, 0.27, 0.95, 0]
const postures = [
  [1, 1],
  [0.7, 1.2],
  [0.5, 1.5],
  [0.35, 1.5],
].flatMap(([short, most]) => [1, -1].map((way) => ({ short, most, way })))

class Tufts {
  readonly position: number[] = []
  readonly colour: number[] = []
  readonly index: number[] = []
  private stature = 0

  private lay({ spots }: Soil) {
    const first = this.position.length / 3
    spots.forEach(({ x, y, z, tint }, k) => {
      const n = first + k
      this.position.push(x, y, z)
      this.colour.push(...tint)
      if (k > 5 && k % 6) this.index.push(n - 7, n - 1, n, n - 7, n, n - 6)
    })
    return (column: number, v: number): Spot => {
      const i = clamp(Math.floor(column), 0, spots.length / 6 - 2)
      let j = 0
      while (j < 4 && rows[j + 1] < v) j++
      const a = clamp(column - i)
      const b = (v - rows[j]) / (rows[j + 1] - rows[j])
      const near = spots[6 * i + j]
      const far = spots[6 * i + j + 7]
      const side = spots[6 * i + j + (a > b ? 6 : 1)]
      const blend = (k: keyof Spot) =>
        a > b
          ? near[k] + a * (side[k] - near[k]) + b * (far[k] - side[k])
          : near[k] + b * (side[k] - near[k]) + a * (far[k] - side[k])
      return { x: blend('x'), y: blend('y'), z: blend('z') }
    }
  }

  plant(h: Height, { root, notches }: Pocket, heap: Soil, random: Random) {
    const soil = this.lay(heap)
    const { crown } = heap
    const cover = ({ x, y, z }: Spot) => z - h(x, y)
    const vigour = clamp(notches[root].rise / 0.026, 0.3, 1)
    this.stature = (this.stature + 0.618) % 1
    const size = 0.034 + 0.036 * vigour + 0.058 * this.stature
    const lean = (random() - 0.5) * 0.34
    const straw = random() ** 2
    const centre = root + 0.7 + 0.6 * random()
    const way = random() < 0.5 ? -1 : 1
    const clumps = [0, 0.24 + 0.22 * random(), -0.2 - 0.3 * random()].map(
      (s) => centre + way * s * notches.length,
    )
    const count = 24 + Math.floor(vigour * 8 + random() * 9)
    for (let i = 0; i < count; i++) {
      const clump = i < count * 0.58 ? 0 : i < count * 0.84 ? 1 : 2
      const column = clumps[clump] + (random() + random() - 1) * (clump ? 0.75 : 1.1)
      const v = 0.16 + 0.42 * random()
      let spot = soil(column, v)
      for (let k = 0.25; k <= 1 && cover(spot) < 0.003; k += 0.25)
        spot = soil(mix(column, root + 1, k), mix(v, crown, k))
      this.blade(h, spot, size * (clump ? 0.5 + random() * 0.34 : 1), lean, straw, random)
    }
  }

  private blade(h: Height, { x, y, z }: Spot, size: number, lean: number, straw: number, random: Random) {
    const kind = random()
    const stem = kind < 0.05
    const thatch = kind > 0.8
    const widths = stem ? stalk : leaf
    const length =
      size * (stem ? 1.25 + 0.3 * random() : thatch ? 0.3 + 0.25 * random() : 0.6 + 0.56 * random())
    const width = 0.001 + 0.001 * random()
    const angle = random() * 2 * Math.PI
    const fan = (0.14 + 0.72 * random()) * (stem ? 0.32 : thatch ? 1.3 : 1)
    const outward = 0.36 + random() * 0.2
    const bendX = Math.cos(angle) * fan
    const bendZ = Math.sin(angle) * fan * 0.36
    const turn = random() * Math.PI
    const twist = random() * 1.6 - 0.8
    const age = stem || thatch ? 0.95 : 0.6 * straw + 0.62 * random() - 0.26
    const light = 0.72 + 0.46 * random()
    const joints = levels.map((t, i) => {
      const bend = t * (0.22 + 0.78 * t)
      return {
        t,
        along: lean * t + bendX * bend,
        up: t - 0.62 * fan * fan * t ** 3,
        out: bendZ * bend,
        dx: width * widths[i] * Math.cos(turn + twist * t),
        dz: width * widths[i] * Math.sin(turn + twist * t),
      }
    })
    const [, ...free] = joints
    const clearance = (reach: number, way: number) =>
      Math.max(
        ...free.flatMap(({ t, along, up, out, dx, dz }) =>
          [-1, 1].map((side) => {
            const rock = h(x + way * reach * along + side * dx, y + reach * up)
            return ((rock + 0.005 - z - side * dz) / reach - out) / t
          }),
        ),
      )
    const posture = postures.find(({ short, most, way }) => clearance(short * length, way) < most)
    if (!posture) return
    const { way } = posture
    const reach = posture.short * length
    const tilt = Math.max(outward, clearance(reach, way))
    for (const { t, along, up, out, dx, dz } of joints) {
      const cx = x + way * reach * along
      const cy = y + reach * up
      const cz = z - 0.004 + reach * (tilt * t + out)
      const fade = clamp(age + 0.34 * t * t)
      const shade = light * (0.2 + 0.8 * t) * (thatch ? 0.72 : 1)
      const r = shade * mix(0.122, 0.43, fade)
      const g = shade * mix(0.176, 0.33, fade)
      const b = shade * mix(0.042, 0.156, fade)
      const n = this.position.length / 3
      this.position.push(cx - dx, cy, cz - dz)
      this.colour.push(r, g, b, 2)
      if (t) this.index.push(n - 2, n - 1, n)
      if (t === 1) break
      this.position.push(cx + dx, cy, cz + dz)
      this.colour.push(r, g, b, 2)
      if (t) this.index.push(n - 1, n + 1, n)
    }
  }
}

const grain = /* glsl */ `
  varying vec3 vSpot;
  float mote(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  float clod(vec2 p) {
    vec2 i=floor(p), f=fract(p);
    f*=f*(3.-2.*f);
    float a=mix(mote(i),mote(i+vec2(1.,0.)),f.x);
    float b=mix(mote(i+vec2(0.,1.)),mote(i+vec2(1.,1.)),f.x);
    return mix(a,b,f.y);
  }
`
const crumble = /* glsl */ `
  #include <color_fragment>
  vec3 crumb=vec3(.5);
  vec2 plot=vSpot.xy+vSpot.z*vec2(.61,-.79);
  float fine=1.-smoothstep(.0006,.0024,length(fwidth(plot)));
  bool earth=vColor.a<1.5;
  if(earth) {
    crumb=vec3(clod(plot*170.),mix(.5,clod(plot*430.+7.),.3+.7*fine),mix(.5,mote(floor(plot*1050.)),fine));
    float lump=.6*crumb.x+.4*crumb.y;
    if(vColor.a+1.2*(lump-.5)<.5) discard;
    diffuseColor.rgb*=(.34+1.32*lump)*(.72+.56*crumb.z);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.155,.135),.6*smoothstep(.955,.985,crumb.z));
  }
`
const lumps = /* glsl */ `
  #include <normal_fragment_maps>
  if(earth) normal=normalize(normal+mat3(viewMatrix)*((crumb-.5)*vec3(1.15,1.15,.7)));
`

function turf() {
  const material = new MeshLambertMaterial({ side: DoubleSide, vertexColors: true })
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 vSpot;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSpot=position;')
    shader.fragmentShader =
      grain +
      shader.fragmentShader
        .replace('#include <color_fragment>', crumble)
        .replace('#include <normal_fragment_maps>', lumps)
  }
  return material
}

export class LedgeGrass {
  readonly mesh: Mesh
  private readonly cuts: number[][] = []
  private readonly order: Uint16Array
  private ends: number[] = []

  constructor(wall: Terrain) {
    let seed = 84186
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const tufts = new Tufts()
    for (let area = 0; area < 6; area++) {
      const ends = [tufts.index.length]
      for (const { pocket, soil } of pockets(wall, area, random)) {
        tufts.plant(wall.height, pocket, soil, random)
        ends.push(tufts.index.length)
      }
      this.cuts.push(ends)
    }
    this.order = Uint16Array.from(tufts.index)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(tufts.position, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(tufts.colour, 4))
    geometry.setIndex(new BufferAttribute(this.order.slice(), 1))
    geometry.computeVertexNormals()
    geometry.setDrawRange(0, 0)
    this.mesh = new Mesh(geometry, turf())
    this.mesh.receiveShadow = true
    this.mesh.visible = false
  }

  setAmounts(amounts: readonly number[]): void {
    const ends = this.cuts.map((cuts, i) => cuts[Math.round(amounts[i] * (cuts.length - 1))])
    if (ends.every((end, i) => end === this.ends[i])) return
    this.ends = ends
    const { geometry } = this.mesh
    const index = geometry.getIndex()!
    let count = 0
    for (let i = 0; i < ends.length; i++) {
      const start = this.cuts[i][0]
      index.array.set(this.order.subarray(start, ends[i]), count)
      count += ends[i] - start
    }
    index.needsUpdate = true
    geometry.setDrawRange(0, count)
    this.mesh.visible = count > 0
  }
}
