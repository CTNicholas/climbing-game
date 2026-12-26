import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { copperRift, seam } from '../../../../tests/granite'

const wall = seam()
const h = wall.height

function range(from: number, to: number, step: number) {
  return Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
}

function section(y: number) {
  const xs = range(0.1, 0.82, 0.01)
  const floor = xs.reduce((a, b) => (h(b, y) < h(a, y) ? b : a))
  const left = Math.max(...range(floor - 0.16, floor, 0.01).map((x) => h(x, y)))
  const right = Math.max(...range(floor, floor + 0.16, 0.01).map((x) => h(x, y)))
  return { floor, left, right, depth: Math.min(left, right) - h(floor, y) }
}

function hands(rock: typeof wall, left: number, right: number, bottom = 0.16, top = 4.55) {
  const spots = range(left, right, 0.02).flatMap((x) =>
    range(bottom, top, 0.02).map((y) => ({ x, y, purchase: rock.contact(x, y, false).purchase })),
  )
  const firm = spots.filter(({ purchase }) => purchase >= 0.81)
  const usable = spots.filter(({ purchase }) => purchase >= 0.44).length / spots.length
  const best = Math.max(...spots.map(({ purchase }) => purchase))
  return { firm, good: firm.length / spots.length, usable, best }
}

test('one leaning crack cuts deep into Golden Seam, with its left side standing above a receding right bank', () => {
  const sections = range(0.2, 2.5, 0.1).map((y) => ({ y, ...section(y) }))
  for (const { y, left, right, depth } of sections) {
    assert.ok(depth > 0.06, `only ${depth} deep at ${y}`)
    assert.ok(left - right > 0.03, `level sides at ${y}: ${left}, ${right}`)
  }
  assert.ok(sections[sections.length - 1].floor - sections[0].floor > 0.2)
  const depths = sections.map(({ depth }) => depth)
  assert.ok(Math.max(...depths) > 0.15 && Math.max(...depths) > 2 * Math.min(...depths), `${depths}`)
})

test('hands, toes and cams fit between the real walls of both cracks', () => {
  for (const [x, y, foot] of [
    [0.54, 2.28, false],
    [0.59, 2.66, false],
    [0.286, 0.274, true],
    [0.498, 1.578, true],
    [0.572, 2.608, true],
    [-0.846, 1.588, false],
    [-0.846, 1.588, true],
  ] as const) {
    const { grip, purchase } = wall.contact(x, y, foot)
    assert.ok(grip === 'jam' && purchase >= 0.81, `${x}, ${y}: ${grip} ${purchase}`)
  }
  for (const [x, y, lean] of [
    [0.39, 1.35, 0.1],
    [-0.91, 1.42, 0.27],
  ]) {
    for (const rise of [-0.02, -0.01, 0, 0.01, 0.02]) {
      const at = x + lean * rise
      const lips = [-0.04, 0.04].map((side) => h(at + side, y + rise) - h(at, y + rise))
      assert.ok(Math.min(...lips) > 0.023, `no opposing lips at ${at}, ${y + rise}: ${lips}`)
    }
  }
})

test('whole panels of Golden Seam are smooth sheets with nothing to hold', () => {
  for (const [left, right, bottom, top] of [
    [-0.6, 0.12, 0.5, 1.3],
    [-0.36, 0.24, 1.72, 2.48],
    [-1.7, -0.95, 2.2, 2.5],
    [-1.2, -0.1, 4.15, 4.38],
  ]) {
    const label = `${left} to ${right}, ${bottom} to ${top}`
    const { best } = hands(wall, left, right, bottom, top)
    assert.ok(best < 0.44, `${label} has a ${best} hold`)
    const spots = range(left, right, 0.03).flatMap((x) =>
      range(bottom, top, 0.03).map((y) => [x, y, h(x, y)]),
    )
    const mean = [0, 1, 2].map((k) => spots.reduce((sum, spot) => sum + spot[k], 0) / spots.length)
    const sum = (a: number, b: number) =>
      spots.reduce((total, spot) => total + (spot[a] - mean[a]) * (spot[b] - mean[b]), 0)
    const [across, up] = [sum(0, 2) / sum(0, 0), sum(1, 2) / sum(1, 1)]
    const waves = spots.map(([x, y, z]) => z - mean[2] - across * (x - mean[0]) - up * (y - mean[1]))
    const rough = Math.sqrt(waves.reduce((total, wave) => total + wave ** 2, 0) / waves.length)
    assert.ok(rough < 0.009, `${label} waves by ${rough}`)
  }
})

test('Golden Seam has under a quarter of the good handholds on Copper Rift, and those on the right line are mostly in the crack', () => {
  const rift = copperRift()
  const [left, right] = [
    [-1.52, -0.66],
    [-0.36, 0.72],
  ].map(([from, to]) => {
    const [here, there] = [wall, rift].map((rock) => hands(rock, from, to))
    assert.ok(here.good < there.good / 4, `${from}: ${here.good} good against ${there.good}`)
    return here
  })
  assert.ok(left.good < 0.02 && left.usable < 0.05, `${left.good} good, ${left.usable} usable on the left`)
  assert.ok(
    right.good < 0.05 && right.usable < 0.18,
    `${right.good} good, ${right.usable} usable on the right`,
  )
  const cracked = right.firm.filter(({ x, y }) => y < 2.9 && Math.abs(x - 0.27 - 0.133 * y) < 0.13).length
  assert.ok(cracked > 0.6 * right.firm.length, `${cracked} of ${right.firm.length} are in the crack`)
})

test('the crack pinches shut under a blank roof, so the way up leads left around overlapping slabs', () => {
  for (const x of range(0.4, 0.8, 0.02))
    for (const y of range(2.94, 3.4, 0.02))
      assert.notEqual(wall.contact(x, y, false).grip, 'jam', `${x}, ${y}`)
  for (const x of [0.2, 0.4, 0.6, 0.8]) assert.ok(h(x, 3.44) - h(x, 3.3) > 0.05, `no roof at ${x}`)
  const { best } = hands(wall, 0.1, 0.92, 2.94, 3.7)
  assert.ok(best < 0.56, `a ${best} hold leads straight up`)
  for (const [x, y] of [
    [-0.04, 2.676],
    [-0.052, 3],
    [-0.208, 3.228],
    [-0.052, 3.6],
    [-0.016, 3.732],
  ])
    assert.ok(wall.contact(x, y, false).purchase >= 0.56, `nothing to hold at ${x}, ${y}`)
})

test('a huge clean blade overhangs beside the crack and tapers away below', () => {
  const reach = (y: number) => Math.max(...range(1, 1.8, 0.02).map((x) => h(x, y)))
  assert.ok(reach(3) > 0.85, `only ${reach(3)}`)
  assert.ok(reach(3) > reach(2) + 0.15 && h(1.3, 2) > h(1.3, 0.8) + 0.2)
})

test('the diagonal lips on Golden Seam keep their rise without centimetre steps along the crest', () => {
  const ray = new Ray(new Vector3(), new Vector3(0, 0, -1))
  for (const [a, b, c, d] of [
    [-1.07, 3.762, -0.86, 3.88],
    [-1.13, 0.71, -0.87, 0.85],
    [-0.05, 2.667, 0.03, 2.704],
  ]) {
    const lip = (x: number) => b + ((x - a) * (d - b)) / (c - a)
    const crest = (x: number) => h(x, lip(x))
    const xs = range(a + 0.01, c - 0.01, 0.005)
    let rise = 0,
      ripple = 0
    for (const x of xs) {
      const y = lip(x)
      rise += h(x, y - 0.012) - h(x, y + 0.012)
      ripple += Math.abs(crest(x) - (crest(x - 0.005) + crest(x + 0.005)) / 2)
      ray.origin.set(x, y, 1)
      const hit = wall.ray(ray)
      assert.ok(hit && hit.point.distanceTo(wall.contact(x, y, false).point) < 1e-5)
    }
    assert.ok(rise / xs.length > 0.01, `lip at ${a}, ${b} rises only ${rise / xs.length}`)
    assert.ok(ripple / xs.length < 0.00035, `lip at ${a}, ${b} ripples by ${ripple / xs.length}`)
  }
  assert.ok(wall.contact(-0.92, 3.85, false).purchase > 0.6)
  assert.ok(wall.contact(0.2, 4.14, false).purchase >= 0.56)
})

test('the slanted bank of the left crack stays continuous up to the thin ledge without filling the slot', () => {
  for (const [y0, x0, y1, x1, depth] of [
    [1.42, -0.942, 1.74, -0.849, 0.033],
    [1.77, -0.838, 1.83, -0.801, 0.02],
  ]) {
    const bank = (y: number) => x0 + ((y - y0) * (x1 - x0)) / (y1 - y0)
    const edge = (y: number) => h(bank(y) + 0.01, y)
    const ys = range(y0, y1, 0.0025)
    let ripple = 0,
      drop = 0
    for (const y of ys) {
      const x = bank(y)
      const bite = h(x - 0.012, y) - h(x + 0.025, y)
      assert.ok(bite > 0.01, `shallow crack at ${y}`)
      drop += bite
      ripple += Math.abs(edge(y) - (edge(y - 0.005) + edge(y + 0.005)) / 2)
    }
    assert.ok(drop / ys.length > depth)
    assert.ok(ripple / ys.length < 0.00035, `crack at ${y0} ripples by ${ripple / ys.length}`)
  }
  assert.ok(wall.contact(-0.74, 1.876, true).purchase >= 0.81)
})
