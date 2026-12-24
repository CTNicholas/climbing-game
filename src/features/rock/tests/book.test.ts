import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { book } from '../../../../tests/granite'

const wall = book()

test('Black Book has a continuous inside corner backed by a broad return, with no projecting central fin', () => {
  const across = new Ray(new Vector3(), new Vector3(1, 0, 0))
  let returnWall = 0
  for (let j = 0; j < 80; j++) {
    const y = 0.32 + j * 0.05
    for (let i = -70; i <= 30; i++) {
      const x = i / 50
      assert.ok(wall.height(x, y) < 0.42, `point at ${x}, ${y}`)
    }
    across.origin.set(0.35, y, 0.52)
    const hit = wall.ray(across, 0.73)
    if (!hit?.face || hit.face.normal.x > -0.72) continue
    if ([1.12, 1.42, 1.72].every((x) => wall.height(x, y) > 0.57)) returnWall++
  }
  assert.ok(returnWall >= 68, `only ${returnWall} broad corner sections`)
})

test('a broken line of thin flakes leads left from the corner through otherwise bare granite', () => {
  for (const [x, y] of [
    [0.61, 3.054],
    [0.36, 3.427],
    [0.135, 3.825],
    [-0.102, 4.15],
  ]) {
    const edge = wall.contact(x, y, false)
    assert.ok(edge.grip === 'crimp' || edge.grip === 'ledge', `${x}, ${y}: ${edge.grip}`)
    assert.ok(edge.purchase >= 0.56, `${x}, ${y}: ${edge.purchase}`)
    assert.ok(wall.height(x, y - 0.02) - wall.height(x, y + 0.02) > 0.012)
    assert.ok(wall.contact(x, y + 0.06, false).purchase < 0.44)
    assert.ok(wall.contact(x, y - 0.06, false).purchase < 0.44)
  }
})

test('both Black Book lines have sparse good edges and few usable hand placements', () => {
  for (const [left, right, limit] of [
    [-1.52, -0.66, 0.13],
    [-0.36, 0.72, 0.105],
  ]) {
    let good = 0
    let usable = 0
    let samples = 0
    for (let x = left; x < right; x += 0.019) {
      for (let y = 0.16; y < 4.55; y += 0.017) {
        const { purchase } = wall.contact(x, y, false)
        if (purchase >= 0.81) good++
        if (purchase >= 0.44) usable++
        samples++
      }
    }
    assert.ok(good / samples < 0.052, `${left}: ${good / samples} good`)
    assert.ok(usable / samples < limit, `${left}: ${usable / samples} usable`)
  }
})

test('the edge of the Black Book return steps in and out between broken blocks instead of running straight', () => {
  const edge: number[] = []
  for (let y = 0.3; y < 4.3; y += 0.05) {
    let x = 0.7
    while (x < 1.8 && wall.height(x, y) < 0.56) x += 0.005
    edge.push(x)
  }
  const mean = edge.reduce((sum, x) => sum + x) / edge.length
  const spread = Math.sqrt(edge.reduce((sum, x) => sum + (x - mean) ** 2, 0) / edge.length)
  let turns = 0
  for (let i = 2; i < edge.length - 2; i++)
    if (Math.abs(edge[i - 2] - 2 * edge[i] + edge[i + 2]) > 0.03) turns++
  assert.ok(spread > 0.035 && turns > 14, JSON.stringify({ spread, turns, edge }))
})

test('the left page of Black Book steps down towards the corner in broken layers', () => {
  let layered = 0
  for (let j = 0; j < 80; j++) {
    const y = 0.32 + j * 0.05
    let steps = 0
    let last = -2
    for (let x = -1.9; x < 0.68; x += 0.01) {
      if (x - last < 0.1 || wall.height(x - 0.015, y) - wall.height(x + 0.015, y) < 0.02) continue
      steps++
      last = x
    }
    if (steps >= 2 && wall.height(-0.72, y) - wall.height(0.66, y) > 0.03) layered++
  }
  assert.ok(layered > 52, `only ${layered} of 80 sections step into the corner`)
})
