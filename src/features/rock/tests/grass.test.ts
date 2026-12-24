import assert from 'node:assert/strict'
import test from 'node:test'
import { type Mesh, MeshLambertMaterial, ShaderLib, Vector3, type WebGLRenderer } from 'three'
import { allPitches, rock } from '../../../../tests/granite'
import type { Granite } from '../geology'
import { areaAt, LedgeGrass } from '../grass'

type Height = Granite['height']

const isSoil = ({ geometry }: Mesh, i: number) => geometry.getAttribute('color').getW(i) < 1.5

function drawn(grass: LedgeGrass, amounts: number[]) {
  grass.setAmounts(amounts)
  const { index, drawRange } = grass.mesh.geometry
  return index!.array.slice(drawRange.start, drawRange.start + drawRange.count)
}

const blank = rock.contact(0, 0, false)

function sprout(height: Height) {
  return new LedgeGrass({ height, contact: () => ({ ...blank, purchase: 0 }) })
}

let pitches: { wall: Granite; grass: LedgeGrass }[] | undefined
function grown() {
  return (pitches ??= allPitches.map((make) => {
    const wall = make()
    return { wall, grass: new LedgeGrass(wall) }
  }))
}

function tufts(grass: LedgeGrass, area: number) {
  const amounts = Array<number>(6).fill(0)
  const found = []
  let count = 0
  for (let step = 1; step <= 20; step++) {
    amounts[area] = step / 20
    const next = drawn(grass, amounts)
    if (next.length > count) found.push(dissect(grass.mesh, next.subarray(count)))
    count = next.length
  }
  return found
}

function dissect(mesh: Mesh, index: ArrayLike<number>) {
  const positions = mesh.geometry.getAttribute('position')
  const soil: Vector3[][] = []
  const blades: Vector3[][] = []
  let blade = new Set<number>()
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i], index[i + 1], index[i + 2]]
    const points = corners.map((n) => new Vector3().fromBufferAttribute(positions, n))
    if (corners.every((n) => isSoil(mesh, n))) {
      soil.push(points)
      continue
    }
    if (!corners.some((n) => blade.has(n))) {
      blade = new Set()
      blades.push([])
    }
    corners.forEach((n, k) => {
      if (!blade.has(n)) blades[blades.length - 1].push(points[k])
      blade.add(n)
    })
  }
  return { soil, blades }
}

function weights([a, b, c]: Vector3[], x: number, y: number) {
  const det = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
  const u = ((x - a.x) * (c.y - a.y) - (y - a.y) * (c.x - a.x)) / det
  const v = ((y - a.y) * (b.x - a.x) - (x - a.x) * (b.y - a.y)) / det
  return [1 - u - v, u, v]
}

function soilAt(soil: Vector3[][], x: number, y: number) {
  let top = -Infinity
  for (const face of soil) {
    const share = weights(face, x, y)
    if (share.every((w) => w > -0.001))
      top = Math.max(
        top,
        share.reduce((z, w, i) => z + w * face[i].z, 0),
      )
  }
  return top
}

function exposed(height: Height, soil: Vector3[][]) {
  const inside = [
    [1, 1, 1],
    [3, 1, 1],
    [1, 3, 1],
    [1, 1, 3],
  ]
  return soil
    .flatMap((face) =>
      inside.map((share) => {
        const at = new Vector3()
        const total = share.reduce((a, b) => a + b)
        share.forEach((w, i) => at.addScaledVector(face[i], w / total))
        return { at, cover: at.z - height(at.x, at.y) }
      }),
    )
    .filter(({ cover }) => cover > 0.0005)
}

function overhang(height: Height, { x, y, z }: Vector3) {
  let below = -Infinity,
    left = -Infinity,
    right = -Infinity
  for (let d = 0.002; d <= 0.03; d += 0.002) {
    if (d <= 0.024) below = Math.max(below, height(x, y - d))
    left = Math.max(left, height(x - d, y))
    right = Math.max(right, height(x + d, y))
  }
  return z - Math.max(below, Math.min(left, right))
}

function profile(patch: ReturnType<typeof exposed>) {
  const centre = patch.reduce((sum, { at }) => sum.add(at), new Vector3()).divideScalar(patch.length)
  let xx = 0,
    xy = 0,
    yy = 0
  for (const { at } of patch) {
    xx += (at.x - centre.x) ** 2
    xy += (at.x - centre.x) * (at.y - centre.y)
    yy += (at.y - centre.y) ** 2
  }
  const angle = Math.atan2(2 * xy, xx - yy) / 2
  const along = patch.map(({ at }) => at.x * Math.cos(angle) + at.y * Math.sin(angle))
  const start = Math.min(...along)
  const end = Math.max(...along)
  const depth = Math.max(...patch.map(({ cover }) => cover))
  const cliff = Math.max(...along.map((u, i) => patch[i].cover - 1.4 * Math.min(u - start, end - u)))
  return { angle, length: end - start, depth, cliff }
}

test('grass assigns the area boundaries to the upper and right controls', () => {
  for (const [y, left] of [
    [5.4, 0],
    [2.98, 0],
    [2.979, 2],
    [1.61, 2],
    [1.609, 4],
    [-0.65, 4],
  ]) {
    assert.equal(areaAt(-0.481, y), left)
    assert.equal(areaAt(-0.48, y), left + 1)
  }
})

test('a smooth sloping face sheds soil, while a small step or a recessed seam can collect it', () => {
  const plane = (x: number, y: number) => 0.18 + x * 0.12 - y * 0.34
  const count = (height: typeof plane) => drawn(sprout(height), Array<number>(6).fill(1)).length
  assert.equal(count(plane), 0)
  assert.ok(count((x, y) => plane(x, y) + (y < 1.1 + x * 0.16 ? 0.024 : 0)) > 0)
  assert.ok(count((x, y) => plane(x, y) - Math.max(0, 0.026 - Math.abs(x - y * 0.08))) > 0)
})

test('a rounded bulge and a drop without a floor give soil nothing to rest on', () => {
  const count = (height: Height) => drawn(sprout(height), Array<number>(6).fill(1)).length
  assert.equal(
    count((x, y) => 0.2 - 0.3 * y + 0.05 * Math.exp(-(((y - 1) / 0.09) ** 2) - (x / 0.4) ** 2)),
    0,
  )
  assert.equal(
    count((_, y) => (y > 1 ? 0.06 : 0) - 0.1 * y),
    0,
  )
})

test('a shelf that falls away too steeply sheds the soil that a flatter one of the same height keeps', () => {
  const count = (run: number) => {
    const height = (_: number, y: number) => 0.3 - 0.1 * y + 0.018 * Math.min(1, Math.max(0, (1 - y) / run))
    return drawn(sprout(height), Array<number>(6).fill(1)).length
  }
  assert.ok(count(0.008) > 0)
  assert.equal(count(0.04), 0)
})

test('grass needs headroom, so a groove behind a ledge can fill while a deep slot there stays bare', () => {
  const count = (deep: number) => {
    const height = (_: number, y: number) =>
      0.3 - deep + (y > 1 ? deep * Math.min(1, (y - 1) / 0.006) : Math.min(deep + 0.03, 8 * (1 - y)))
    return drawn(sprout(height), Array<number>(6).fill(1)).length
  }
  assert.ok(count(0.01) > 0)
  assert.equal(count(0.045), 0)
})

test('soil fills a wide crack from wall to wall, while a scratch and an open trough stay bare', () => {
  const lean = 0.35
  const across = (x: number, y: number) => ((x + 5 - lean * y) % 0.4) - 0.2
  const patches = (width: number, deep: number) => {
    const grass = sprout(
      (x, y) => 0.3 - 0.1 * y - deep * Math.min(1, Math.max(0, (width / 2 - Math.abs(across(x, y))) / 0.012)),
    )
    return [0, 1, 2, 3, 4, 5].flatMap((area) => tufts(grass, area))
  }
  const crack = patches(0.041, 0.028)
  assert.ok(crack.length >= 48, `${crack.length} patches in the crack`)
  for (const { soil } of crack) {
    const sides = soil.flat().map(({ x, y }) => across(x, y))
    assert.ok(Math.min(...sides) < -0.008 && Math.max(...sides) > 0.008, `${sides}`)
    assert.ok(sides.every((side) => Math.abs(side) < 0.022))
  }
  assert.equal(patches(0.041, 0.005).length, 0)
  assert.equal(patches(0.16, 0.028).length, 0)
})

test('a smooth upright corner gives soil nothing to rest on until it leans', () => {
  const count = (lean: number) => {
    const height = (x: number, y: number) => 0.3 - 0.1 * y + 0.7 * Math.abs(((x + 5 - lean * y) % 0.5) - 0.25)
    return drawn(sprout(height), Array<number>(6).fill(1)).length
  }
  assert.equal(count(0), 0)
  assert.ok(count(0.3) > 0)
})

function shelves(present: (x: number) => boolean): Height {
  return (x, y) => {
    const below = 0.8 - ((y + 2) % 0.8)
    const aside = Math.abs(((x + 5) % 0.9) - 0.45)
    const reach = Math.min(1, below / 0.003) * Math.min(1, Math.max(0, (0.06 - below) / 0.05))
    const end = Math.min(1, Math.max(0, (0.12 - aside) / 0.012))
    return 0.3 - 0.1 * y + (present(x) ? 0.014 * reach * end : 0)
  }
}

test('smooth rock with a few short ledges packs shorter patches along them', () => {
  const height = shelves(() => true)
  const grass = sprout(height)
  for (let area = 0; area < 6; area++) {
    const found = tufts(grass, area)
    assert.ok(found.length >= 10, `${found.length} tufts in area ${area}`)
    for (const { soil } of found) {
      const { length } = profile(exposed(height, soil))
      assert.ok(length > 0.01 && length < 0.09, `${length} of soil in area ${area}`)
    }
  }
})

test('an area with nothing nearby on its bank finds a ledge further along the wall', () => {
  const height = shelves((x) => Math.abs(x) < 1.2 || Math.abs(x) > 2.5)
  const grass = sprout(height)
  for (let area = 0; area < 6; area++) {
    const roots = tufts(grass, area).flatMap(({ blades }) => blades.map(([root]) => root.x))
    assert.ok(
      roots.some((x) => Math.abs(x) > 2.5),
      `bare bank in area ${area}`,
    )
    assert.ok(
      roots.some((x) => Math.abs(x) < 1.2),
      `bare line in area ${area}`,
    )
  }
})

test('soil runs level along a ledge and follows a steep joint uphill', () => {
  const angles = (height: Height) => {
    const grass = sprout(height)
    return [0, 1, 2, 3, 4, 5]
      .flatMap((area) => tufts(grass, area))
      .map(({ soil }) => Math.abs(profile(exposed(height, soil)).angle))
  }
  const level = angles((_, y) => 0.2 - 0.1 * y - 0.031 * Math.floor(y / 0.31))
  assert.ok(level.length > 8 && level.every((angle) => angle < 0.2), `${level}`)
  const steep = angles((x, y) => 0.2 - 0.1 * y - Math.max(0, 0.024 - Math.abs((x + 5 - 0.1 * y) % 0.4) * 1.6))
  assert.ok(steep.length > 8 && steep.every((angle) => angle > 1.2), `${steep}`)
})

test('each area grows distinct rooted tufts on uphill breaks from the climbing lines to the banks', () => {
  for (const { wall, grass } of grown()) {
    const positions = grass.mesh.geometry.getAttribute('position')
    for (let area = 0; area < 6; area++) {
      const amounts = Array<number>(6).fill(0)
      const roots: Vector3[] = []
      const heights: number[] = []
      let count = 0
      for (let step = 1; step <= 20; step++) {
        amounts[area] = step / 20
        const next = drawn(grass, amounts)
        const patch = new Set(next.subarray(count))
        count = next.length
        const label = `${wall.face} area ${area} at ${step * 5}%`
        if (step === 5 || step === 9) {
          const tufts = heights.length + Number(patch.size > 0)
          assert.ok(tufts >= 2 && tufts <= 6, label)
        }
        if (!patch.size) continue
        const points = Array.from(patch, (i) => new Vector3().fromBufferAttribute(positions, i))
        const earth = Array.from(patch)
          .filter((i) => isSoil(grass.mesh, i))
          .map((i) => new Vector3().fromBufferAttribute(positions, i))
        assert.ok(earth.length > 12, `grass without soil on ${label}`)
        assert.ok(
          earth.some(({ x, y, z }) => z <= wall.height(x, y)),
          `floating soil on ${label}`,
        )
        assert.ok(
          earth.some(({ x, y, z }) => z > wall.height(x, y) + 0.003),
          `buried soil on ${label}`,
        )
        assert.ok(
          earth.some(({ x, y }) => {
            const z = wall.height(x, y)
            const step = wall.height(x, y - 0.016) - z
            const seam = Math.min(wall.height(x - 0.026, y), wall.height(x + 0.026, y)) - z
            return (step > 0.009 && step + wall.height(x, y + 0.016) - z > 0.004) || seam > 0.006
          }),
          `no shelf or crack to catch soil on ${label}`,
        )
        const base = points.filter(({ x, y, z }) => z <= wall.height(x, y))
        assert.ok(base.length >= 12, `floating blades on ${label}`)
        assert.ok(
          base.every(({ x, y }) => areaAt(x, y) === area),
          `stray roots on ${label}`,
        )
        assert.ok(
          base.some(({ x, y }) => x < -1.65 || x > 0.85 || wall.contact(x, y, false).purchase < 0.81),
          `grass centred on a good hold on ${label}`,
        )
        assert.ok(base.some(({ x, y }) => wall.height(x, y - 0.012) - wall.height(x, y + 0.012) > 0.003))
        assert.ok(
          points.some(({ x, y, z }) => z > wall.height(x, y) + 0.014),
          `buried blades on ${label}`,
        )
        const ys = points.map((v) => v.y)
        heights.push(Math.max(...ys) - Math.min(...ys))
        roots.push(...base)
      }
      const label = `${wall.face} area ${area}`
      assert.ok(heights.length >= 8 && heights.length <= 16, `${label} has ${heights.length} tufts`)
      assert.ok(Math.max(...heights) - Math.min(...heights) > 0.025, `uniform grass on ${label}`)
      assert.ok(
        roots.some(({ x }) => x < -1.8 || x > 1.3),
        `bare bank on ${label}`,
      )
      assert.ok(
        roots.some(({ x }) => x > -1.65 && x < 0.85),
        `bare line on ${label}`,
      )
    }
  }
})

function settled(height: Height, grass: LedgeGrass, face: string) {
  let count = 0
  for (let area = 0; area < 6; area++) {
    tufts(grass, area).forEach(({ soil }, i) => {
      count++
      const patch = exposed(height, soil)
      const { x, y } = soil[Math.floor(soil.length / 2)][0]
      const label = `${face} area ${area} patch ${i} near ${x.toFixed(3)}, ${y.toFixed(3)}`
      const deep = patch.filter(({ cover }) => cover > 0.003)
      const loose = deep.map(({ at }) => overhang(height, at)).filter((gap) => gap > 0.003)
      assert.ok(loose.length < 0.04 * patch.length, `${loose.length}/${patch.length} unheld on ${label}`)
      assert.ok(Math.max(0, ...loose) < 0.008, `soil hangs ${Math.max(...loose)} off ${label}`)
      const { depth, cliff } = profile(patch)
      assert.ok(depth < 0.026, `a ${depth} slab on ${label}`)
      assert.ok(cliff < 0.012, `soil ends in a ${cliff} face on ${label}`)
      const root = Math.max(...soil.flat().map((v) => v.z - height(v.x, v.y)))
      assert.ok(root > 0.0035, `only ${root} of soil to root in on ${label}`)
      const turned = soil.filter(([a, b, c]) => b.clone().sub(a).cross(c.clone().sub(a)).z < -1e-9)
      assert.equal(turned.length, 0, `soil doubles back on ${label}`)
    })
  }
  return count
}

test('rock holds every patch of soil from below or on both sides, and the soil thins out at each end', () => {
  for (const { wall, grass } of grown()) settled(wall.height, grass, wall.face)
})

function broken(seed: number, size: number): Height {
  const chance = (i: number, j: number, k: number) => {
    const n = Math.sin(127.1 * i + 311.7 * j + 74.7 * k + 19.3 * seed) * 43758.5453
    return n - Math.floor(n)
  }
  return (x, y) => {
    const column = Math.floor(x / size)
    const row = Math.floor(y / size)
    let near = Infinity
    let next = Infinity
    let block = 0
    for (let i = column - 1; i <= column + 1; i++) {
      for (let j = row - 1; j <= row + 1; j++) {
        const dx = x - (i + chance(i, j, 0)) * size
        const dy = y - (j + chance(i, j, 1)) * size
        const away = Math.hypot(dx, dy)
        next = Math.min(next, Math.max(near, away))
        if (away >= near) continue
        near = away
        block =
          0.05 * chance(i, j, 2) + 0.4 * (chance(i, j, 3) - 0.5) * dx + (0.5 * chance(i, j, 4) - 0.35) * dy
      }
    }
    return 0.3 - 0.1 * y + block - 0.022 * Math.max(0, 1 - (next - near) / 0.014)
  }
}

test('soil settles the same way in any broken rock, whatever the blocks and cracks between them', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const height = broken(seed, 0.13 + 0.02 * seed)
    const count = settled(height, sprout(height), `broken face ${seed}`)
    assert.ok(count > 40, `only ${count} pockets on broken face ${seed}`)
  }
})

test('sparse grass favours pockets beside a crack and reaches the open ledges as it fills in', () => {
  const crack = (height: Height, { x, y }: Vector3) =>
    [0, 0.02].some((rise) => {
      const line = Array.from({ length: 17 }, (_, i) => height(x + (i - 8) * 0.01, y + rise))
      return line.slice(3, 14).some((z, i) => {
        const sides = [line.slice(i, i + 3), line.slice(i + 4, i + 7)]
        return Math.min(...sides.map((side) => Math.max(...side))) > z + 0.006
      })
    })
  const first: boolean[] = []
  const later: boolean[] = []
  for (const { wall, grass } of grown()) {
    for (let area = 0; area < 6; area++) {
      tufts(grass, area).forEach(({ blades }, i) => {
        const root = blades.reduce((sum, [left]) => sum.add(left), new Vector3()).divideScalar(blades.length)
        ;(i < 4 ? first : later).push(crack(wall.height, root))
      })
    }
  }
  const share = (found: boolean[]) => found.filter(Boolean).length / found.length
  assert.ok(share(first) > 1.45 * share(later), `${share(first)} beside a crack, then ${share(later)}`)
})

test('each patch of soil has its own pocket and never runs into a neighbour', () => {
  for (const { wall, grass } of grown()) {
    const patches = [0, 1, 2, 3, 4, 5]
      .flatMap((area) => tufts(grass, area))
      .map(({ soil }) => exposed(wall.height, soil).map(({ at }) => at))
    patches.forEach((patch, i) => {
      for (const other of patches.slice(i + 1)) {
        if (Math.hypot(patch[0].x - other[0].x, patch[0].y - other[0].y) > 0.3) continue
        const near = patch.find((a) => other.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.003))
        assert.ok(!near, `overlapping soil on ${wall.face} at ${near?.toArray()}`)
      }
    })
  }
})

test('every blade starts inside the soil, never on bare rock beside it', () => {
  for (const { wall, grass } of grown()) {
    for (let area = 0; area < 6; area++) {
      tufts(grass, area).forEach(({ soil, blades }, i) => {
        assert.ok(blades.length >= 12, `sparse tuft ${i} on ${wall.face} area ${area}`)
        for (const [left, right] of blades) {
          const { x, y, z } = left.clone().lerp(right, 0.5)
          const top = soilAt(soil, x, y)
          const floor = Math.min(...[-1e-6, 0, 1e-6].map((nudge) => wall.height(x + nudge, y)))
          assert.ok(
            top > floor + 0.001 && z < top && z > top - 0.006,
            `loose blade in tuft ${i} on ${wall.face} area ${area} at ${x.toFixed(3)}, ${y.toFixed(3)}`,
          )
        }
      })
    }
  }
})

test('no blade grows through the rock, however close the walls stand around its root', () => {
  for (const { wall, grass } of grown()) {
    for (let area = 0; area < 6; area++) {
      tufts(grass, area).forEach(({ blades }, i) => {
        const buried = blades
          .flatMap((blade) => blade.slice(2))
          .filter(({ x, y, z }) => z <= wall.height(x, y))
        assert.equal(buried.length, 0, `tuft ${i} on ${wall.face} area ${area} enters the rock`)
      })
    }
  }
})

test('blades lean out past a bulge above their ledge instead of thinning out', () => {
  const height = (_: number, y: number) =>
    0.3 - 0.1 * y + (y < 1 ? 0.0165 : 0.0125 * Math.min(1, (y - 1) / 0.012))
  const grass = sprout(height)
  const found = [4, 5].flatMap((area) => tufts(grass, area))
  assert.ok(found.length > 12, `only ${found.length} tufts`)
  for (const { blades } of found) {
    assert.ok(blades.length > 20, `only ${blades.length} blades`)
    assert.ok(blades.flatMap((blade) => blade.slice(2)).every(({ x, y, z }) => z > height(x, y)))
  }
})

test('soil patches vary in size with their ledges and crumble away along the line where they meet the rock', () => {
  for (const { wall, grass } of grown()) {
    const patches = [0, 1, 2, 3, 4, 5]
      .flatMap((area) => tufts(grass, area))
      .map(({ soil }) => profile(exposed(wall.height, soil)))
    const spread = (sizes: number[]) => {
      const sorted = sizes.sort((a, b) => a - b)
      return sorted[Math.floor(0.9 * sorted.length)] / sorted[Math.floor(0.1 * sorted.length)]
    }
    assert.ok(spread(patches.map(({ length }) => length)) > 1.5, `uniform lengths on ${wall.face}`)
    assert.ok(spread(patches.map(({ depth }) => depth)) > 1.5, `uniform depths on ${wall.face}`)
    const { position, color } = grass.mesh.geometry.attributes
    for (let i = 0; i < position.count; i++) {
      if (!isSoil(grass.mesh, i)) continue
      const cover = position.getZ(i) - wall.height(position.getX(i), position.getY(i))
      if (Math.abs(cover) < 0.0001) continue
      assert.equal(color.getW(i) > 0.5, cover > 0, `margin away from the rock on ${wall.face} at ${cover}`)
    }
  }
})

test('soil stays dark and muted under a warm sun, with grain and a crumbling margin in the same material', () => {
  const { mesh } = new LedgeGrass(rock)
  const { material } = mesh
  const colours = mesh.geometry.getAttribute('color')
  let earth = 0
  for (let i = 0; i < colours.count; i++) {
    if (!isSoil(mesh, i)) continue
    earth++
    const [r, g, b] = [colours.getX(i), colours.getY(i), colours.getZ(i)]
    assert.ok(r > g && g > b && r < 0.2 && r < 2.2 * b, `${[r, g, b]}`)
  }
  assert.ok(earth > 1000)
  assert.ok(material instanceof MeshLambertMaterial && !material.transparent)
  const { vertexShader, fragmentShader } = ShaderLib.lambert
  const shader = { vertexShader, fragmentShader, uniforms: {} }
  material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0], {} as WebGLRenderer)
  assert.notEqual(shader.vertexShader, vertexShader)
  const [colour, light] = ['color_fragment', 'lights_fragment_begin'].map((chunk) =>
    shader.fragmentShader.indexOf(`#include <${chunk}>`),
  )
  const margin = shader.fragmentShader.indexOf('discard')
  assert.ok(colour > 0 && margin > colour && light > margin)
})

test('grass densities reveal fixed ranks independently and turning them all off removes the draw', () => {
  const grass = new LedgeGrass(rock)
  const { geometry } = grass.mesh
  const positions = geometry.getAttribute('position')
  const low = drawn(grass, [0, 0, 0, 0, 0, 0.25])
  const high = drawn(grass, [0, 0, 0, 0, 0, 1])
  assert.ok(low.length > 0 && low.length < high.length)
  assert.deepEqual(high.subarray(0, low.length), low)
  const other = drawn(grass, [0.4, 0, 1, 0, 0, 0])
  const combined = drawn(grass, [0.4, 0, 1, 0, 0, 0.25])
  assert.deepEqual(new Set(combined), new Set([...other, ...low]))
  assert.ok(grass.mesh.visible)
  const version = geometry.index!.version
  grass.setAmounts([0.4, 0, 1, 0, 0, 0.25])
  assert.equal(geometry.index!.version, version)
  assert.equal(drawn(grass, [0, 0, 0, 0, 0, 0]).length, 0)
  assert.equal(grass.mesh.visible, false)
  assert.deepEqual(drawn(grass, [0, 0, 0, 0, 0, 0.25]), low)
  assert.equal(grass.mesh.geometry.getAttribute('position'), positions)
  assert.deepEqual(new LedgeGrass(rock).mesh.geometry.getAttribute('position').array, positions.array)
})

test('grass receives sun shadows in one coloured batch within the default and full triangle budgets', () => {
  const grass = new LedgeGrass(rock)
  const { mesh } = grass
  assert.ok(mesh.receiveShadow && !mesh.castShadow)
  assert.ok(!Array.isArray(mesh.material) && mesh.geometry.groups.length === 0)
  assert.ok(mesh.geometry.hasAttribute('normal') && mesh.geometry.hasAttribute('color'))
  const usual = drawn(grass, Array<number>(6).fill(0.45)).length / 3
  const full = drawn(grass, Array<number>(6).fill(1)).length / 3
  assert.ok(usual > 0 && usual < 15000, `${usual} triangles at 45%`)
  assert.ok(full > usual && full < 35000, `${full} triangles at 100%`)
})
