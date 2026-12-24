import assert from 'node:assert/strict'
import test from 'node:test'
import { DoubleSide, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { book, copperRift, glass, sundial } from '../../../../tests/granite'
import { facets } from '../facets'

const wall = glass()

function breaks(rock: typeof wall, left: number, right: number, bottom = -0.4, top = 5) {
  const skins = [rock.slab, facets(rock.flake)].map((skin) => new MeshBVH(skin, { indirect: true }))
  const ray = new Ray(new Vector3(), new Vector3(0, 0, -1))
  const drawn = (x: number, y: number) => {
    ray.origin.set(x, y, 3)
    const hits = skins.flatMap((skin) => skin.raycastFirst(ray, DoubleSide) ?? [])
    const { point, normal } = hits.reduce((a, b) => (a.distance < b.distance ? a : b))
    return { z: point.z, normal: normal! }
  }
  const widths: number[] = []
  const survey = (
    from: number,
    to: number,
    low: number,
    high: number,
    place: (s: number, t: number) => [number, number],
  ) => {
    for (let t = low; t <= high; t += 0.06) {
      const heights: number[] = []
      for (let s = from; s < to; s += 0.005) heights.push(rock.height(...place(s, t)))
      const drops = heights.slice(5).map((z, i) => heights[i] - z)
      drops.forEach((drop, i) => {
        const nearby = drops.slice(Math.max(0, i - 8), i + 9)
        if (Math.abs(drop) < 0.025 || nearby.some((other) => Math.abs(other) > Math.abs(drop))) return
        const crest = from + (drop > 0 ? i : i + 5) * 0.005
        const line = Array.from({ length: 71 }, (_, k) =>
          drawn(...place(crest + Math.sign(drop) * (k - 20) * 0.001, t)),
        )
        const falls = line.slice(1).map((at, k) => line[k].z - at.z)
        const foot = falls.indexOf(Math.max(...falls)) + 1
        let width = 0.06
        for (let a = 0; a < foot; a++)
          for (let b = a + 1; b <= foot; b++)
            if (line[a].normal.angleTo(line[b].normal) > 0.7 || falls[b - 1] > 0.008) {
              width = Math.min(width, (b - a) * 0.001)
              break
            }
        widths.push(width)
      })
    }
  }
  survey(left, right, bottom, top, (s, t) => [s, t])
  survey(bottom, top, left, right, (s, t) => [t, s])
  widths.sort((a, b) => a - b)
  return {
    steps: widths.length,
    median: widths[widths.length >> 1],
    sharp: widths.filter((width) => width < 0.0055).length / widths.length,
  }
}

test('the main steps of Pale Glass and the Black Book page break within a few millimetres, as Copper Rift does', () => {
  const copper = breaks(copperRift(), -2, 2)
  const walls = { glass: breaks(wall, -2, 2.1), book: breaks(book(), -2, 0.6) }
  for (const [name, edges] of Object.entries(walls)) {
    const line = JSON.stringify({ name, edges, copper })
    assert.ok(edges.steps > 150 && edges.median < 0.0035, line)
    assert.ok(edges.sharp > copper.sharp, line)
  }
})

function hands(rock: typeof wall, left: number, right: number, bottom = 0.16, top = 4.55) {
  let good = 0
  let usable = 0
  let count = 0
  for (let x = left; x < right; x += 0.019) {
    for (let y = bottom; y < top; y += 0.017) {
      const { purchase } = rock.contact(x, y, false)
      if (purchase >= 0.81) good++
      if (purchase >= 0.44) usable++
      count++
    }
  }
  return { good: good / count, usable: usable / count }
}

test('both Pale Glass lines offer at least a third fewer good handholds than Sundial Arête', () => {
  const arete = sundial()
  for (const [left, right] of [
    [-1.52, -0.66],
    [-0.36, 0.72],
  ]) {
    const slab = hands(wall, left, right)
    const reference = hands(arete, left, right)
    const line = JSON.stringify({ left, slab, reference })
    assert.ok(slab.good < (2 / 3) * reference.good, line)
    assert.ok(slab.usable < reference.usable, line)
  }
})

test('Pale Glass crosses nearly a metre of open stone on staggered medium crimps', () => {
  const crux = hands(wall, -0.36, 0.72, 2.76, 3.71)
  assert.ok(crux.good === 0 && crux.usable < 0.01, JSON.stringify(crux))
  for (const [x, y] of [
    [-0.287, 3.04],
    [0.153, 3.245],
    [-0.119, 3.493],
  ]) {
    const hand = wall.contact(x, y, false)
    assert.equal(hand.grip, 'crimp')
    assert.ok(hand.purchase >= 0.56 && hand.purchase < 0.81, `${x}, ${y}: ${hand.purchase}`)
    assert.equal(wall.contact(x, y - 0.07, false).grip, 'none')
  }
})

test('the thin west sweep has almost no usable edges between the low split and middle station', () => {
  const sweep = hands(wall, -1.52, -0.66, 2.035, 3.02)
  assert.ok(sweep.good < 0.005 && sweep.usable < 0.015, JSON.stringify(sweep))
  for (const [x, y] of [
    [-0.687, 2.258],
    [-1.055, 2.554],
    [-1.047, 2.896],
  ]) {
    const hand = wall.contact(x, y, false)
    assert.equal(hand.grip, 'crimp')
    assert.ok(hand.purchase >= 0.56 && hand.purchase < 0.81, `${x}, ${y}: ${hand.purchase}`)
  }
})

test('Pale Glass and Black Book leave most of both lines blank, with few good edges near a hurried hand', () => {
  for (const [name, rock] of Object.entries({ glass: wall, book: book() })) {
    for (const [left, right] of [
      [-1.52, -0.66],
      [-0.36, 0.72],
    ]) {
      const edges: { x: number; y: number; good: boolean }[] = []
      for (let x = left - 0.12; x < right + 0.12; x += 0.018) {
        for (let y = 0.04; y < 4.67; y += 0.013) {
          const { purchase } = rock.contact(x, y, false)
          if (purchase >= 0.44) edges.push({ x, y, good: purchase >= 0.81 })
        }
      }
      let blank = 0
      let assisted = 0
      let count = 0
      for (let x = left; x <= right; x += 0.043) {
        for (let y = 0.16; y < 4.55; y += 0.043) {
          const near = edges.filter((edge) => Math.hypot(edge.x - x, edge.y - y) < 0.12)
          if (!near.length) blank++
          if (near.some((edge) => edge.good && Math.hypot(edge.x - x, edge.y - y) < 0.107)) assisted++
          count++
        }
      }
      const line = JSON.stringify({ name, left, blank: blank / count, assisted: assisted / count })
      assert.ok(blank > 0.45 * count, line)
      assert.ok(assisted < 0.18 * count, line)
    }
  }
})

test('Pale Glass stays open across both lines without isolated spikes or a projecting tower', () => {
  const h = wall.height
  for (let i = -89; i <= 89; i++) {
    for (let j = 0; j <= 235; j++) {
      const x = i / 50
      const y = j / 50
      const z = h(x, y)
      const shoulder = Math.max(h(x - 0.05, y), h(x + 0.05, y), h(x, y - 0.05), h(x, y + 0.05))
      assert.ok(z < 0.5 && z - shoulder < 0.035, `${x}, ${y}: depth ${z}, shoulder ${shoulder}`)
    }
  }
})

test('Pale Glass and Black Book fold into tilted ribs and scoops, leaving hardly any body-sized flat panels', () => {
  for (const [name, h] of Object.entries({ glass: wall.height, book: book().height })) {
    const flats: string[] = []
    let panels = 0
    for (let x = -1.35; x <= 1.41; x += 0.12) {
      for (let y = 0.5; y <= 4.21; y += 0.12) {
        let mean = 0
        let across = 0
        let up = 0
        let span = 0
        const depths: [number, number, number][] = []
        for (let i = -8; i <= 8; i++) {
          for (let j = -8; j <= 8; j++) {
            const u = i / 20
            const v = j / 20
            const z = h(x + u, y + v)
            depths.push([u, v, z])
            mean += z / 289
            across += u * z
            up += v * z
            span += u * u
          }
        }
        let error = 0
        for (const [u, v, z] of depths) error += (z - mean - (across * u + up * v) / span) ** 2
        if (Math.sqrt(error / depths.length) < 0.015) flats.push(`${x.toFixed(2)}, ${y.toFixed(2)}`)
        panels++
      }
    }
    assert.ok(flats.length < panels * 0.06, `${name}: ${flats.length} of ${panels} flat: ${flats.join('; ')}`)
  }
})

test('overlapping Pale Glass sheets face down across both lines, so their broken edges give shadow and no free holds', () => {
  for (const [left, right] of [
    [-1.5, -0.68],
    [-0.34, 0.7],
    [1.05, 1.75],
  ]) {
    let overlaps = 0
    let columns = 0
    for (let x = left; x <= right; x += 0.06) {
      columns++
      let last = -1
      for (let y = 0.1; y < 4.6; y += 0.01) {
        if (y - last < 0.12 || wall.height(x, y + 0.02) - wall.height(x, y - 0.02) < 0.024) continue
        overlaps++
        last = y
      }
    }
    assert.ok(overlaps > columns * 2.4, `${left}: ${overlaps} overlaps in ${columns} columns`)
  }
})
