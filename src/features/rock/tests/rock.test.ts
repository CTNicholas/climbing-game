import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { DoubleSide, OrthographicCamera, Ray, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { rock, splitPillar } from '../../../../tests/granite'

type Sample = { x: number; y: number; purchase: number; grip: string; point: Vector3 }

const pillar = splitPillar()

function surveySamples() {
  let best: Sample | null = null
  let worst: Sample | null = null
  for (let y = -0.1; y <= 4.8; y += 0.12) {
    for (let x = -1.2; x <= 1.2; x += 0.08) {
      const patch = rock.contact(x, y, false)
      const sample = { x, y, purchase: patch.purchase, grip: patch.grip, point: patch.point }
      if (!best || sample.purchase > best.purchase) best = sample
      if (!worst || sample.purchase < worst.purchase) worst = sample
    }
  }
  if (!best || !worst) throw new Error('unable to survey contact samples')
  return { best, worst }
}

test('contact sampling finds stronger crack-like zones than smooth zones', () => {
  const { best, worst } = surveySamples()
  assert.ok(best.purchase > 0.5)
  assert.ok(worst.purchase < 0.2)
  assert.ok(best.purchase - worst.purchase > 0.3)
  assert.notEqual(best.grip, 'none')
})

test('finite rays hit where expected and miss when too short', () => {
  const { best, worst } = surveySamples()
  const fromBest = new Ray(new Vector3(best.x, best.y, best.point.z + 0.8), new Vector3(0, 0, -1))
  const hitBest = rock.ray(fromBest, 1.2)
  assert.ok(hitBest)
  if (!hitBest) return
  assert.ok(Math.abs(hitBest.point.z - best.point.z) < 0.02)

  const missBest = rock.ray(fromBest, 0.2)
  assert.equal(missBest, null)

  const fromWorst = new Ray(new Vector3(worst.x - 0.5, worst.y, worst.point.z + 0.05), new Vector3(1, 0, 0))
  const hitWorst = rock.ray(fromWorst, 3)
  assert.ok(hitWorst)
  const tooShortWorst = rock.ray(fromWorst, 0.05)
  assert.equal(tooShortWorst, null)
})

test('culling leaves every triangle intact and grazing rays find the first visible face across tile edges', () => {
  const index = rock.slab.getIndex()!
  let start = 0
  assert.ok(rock.tiles.length > 1)
  for (const tile of rock.tiles) {
    assert.equal(tile.getIndex() === index, true)
    assert.equal(tile.getAttribute('normal') === rock.slab.getAttribute('normal'), true)
    assert.equal(tile.drawRange.start, start)
    const sphere = tile.boundingSphere!
    const v = new Vector3()
    const position = tile.getAttribute('position')
    start += tile.drawRange.count
    for (let i = tile.drawRange.start; i < start; i++) {
      v.fromBufferAttribute(position, index.getX(i))
      assert.ok(sphere.containsPoint(v), 'culling could clip rock at the edge of a view')
    }
  }
  assert.equal(start, index.count)
  const slab = new MeshBVH(rock.slab, { indirect: true })
  const flake = new MeshBVH(rock.flake, { indirect: true })
  for (let k = 0; k < 160; k++) {
    const target = new Vector3((k % 19) * 0.24 - 2.75, (k % 23) * 0.37 - 2, 0)
    target.z = rock.height(target.x, target.y)
    const origin = new Vector3(3.3 * Math.sin(k), 2 + 5.3 * Math.cos(k), k % 2 ? 0.25 : -0.19)
    if (k % 5 === 0) origin.x = target.x
    if (k % 7 === 0) origin.y = target.y
    const ray = new Ray(origin, target.clone().sub(origin).normalize())
    const hit = slab.raycastFirst(ray, DoubleSide, 0.001, 16)
    const expected = flake.raycastFirst(ray, DoubleSide, 0.001, hit?.distance ?? 16) ?? hit
    const actual = rock.ray(ray)
    assert.ok(actual && expected && actual.point.distanceTo(expected.point) < 1e-5, `ray ${k}`)
  }
})

test('tight views submit only the strip around the hand and a separate sun view restores the whole wall', () => {
  const camera = new OrthographicCamera(-0.15, 0.15, 0.15, -0.15, 0.01, 10)
  camera.position.set(0.225, 1.59, 1)
  camera.updateMatrixWorld()
  const sun = new OrthographicCamera(-1000, 1000, 1000, -1000, 0.01, 3000)
  sun.position.z = 1000
  sun.updateMatrixWorld()
  let count = 0,
    full = 0
  for (const tile of rock.tiles) {
    tile.frame(camera)
    count += tile.drawRange.count
    tile.frame(sun)
    full += tile.drawRange.count
  }
  assert.ok(count > 0 && count < full / 10, `${count} of ${full} indices submitted for a hand`)
  assert.equal(full, rock.slab.getIndex()!.count)
})

test('the exposed buttress turns away from the pitch while the climbing face stays continuous', () => {
  for (const y of [0.4, 1.2, 2.4, 3.6]) {
    assert.ok(rock.height(-4, y) < rock.height(-1.8, y) - 1.25)
    const ray = new Ray(new Vector3(-1.18, y, 1), new Vector3(0, 0, -1))
    const hit = rock.ray(ray)
    assert.ok(hit)
    assert.ok(Math.abs(hit.point.z - rock.height(-1.18, y)) < 0.0001)
  }
})

test('the playable face has more small upward edges than steep side walls, with room between clusters', () => {
  let shelves = 0,
    sides = 0,
    deep = 0,
    quiet = 0,
    count = 0
  for (let j = 0; j < 225; j++) {
    for (let i = -75; i < 75; i++) {
      const x = i / 50,
        y = j / 50
      const across = Math.abs(rock.height(x + 0.025, y) - rock.height(x - 0.025, y))
      const top = rock.height(x, y - 0.012) - rock.height(x, y + 0.018)
      if (across > 0.036) sides++
      if (across > 0.07) deep++
      if (top > 0.012 && top < 0.041) shelves++
      if (across < 0.007 && Math.abs(top) < 0.006) quiet++
      count++
    }
  }
  const report = JSON.stringify({ shelves, sides, deep, quiet, count })
  assert.ok(shelves > sides * 2 && shelves > count * 0.03, report)
  assert.ok(deep / count < 0.012 && quiet / count > 0.42, report)
})

test('a fingertip shelf is a real rise on the visible triangles, with blank stone above it', () => {
  const ledge = rock.contact(0.225, 1.594, false)
  assert.ok(ledge.grip === 'crimp' || ledge.grip === 'ledge')
  assert.ok(ledge.purchase > 0.54)
  const from = (y: number) => rock.ray(new Ray(new Vector3(0.225, y, 1), new Vector3(0, 0, -1)))!.point
  const rise = from(1.579).z - from(1.617).z
  assert.ok(rise > 0.012 && rise < 0.04, `rise ${rise}`)
  assert.ok(ledge.point.distanceTo(from(1.594)) < 1e-5)
  assert.ok(rock.contact(0.198, 1.66, false).purchase < 0.16)
})

test('a hand gets the shelf at the lip under its pads, not on the smooth face just below it', () => {
  for (const wall of [rock, pillar]) {
    for (const [x, lip, below] of [
      [0.225, 1.594, 1.577],
      [0.225, 1.594, 1.573],
      [0.335, 1.338, 1.314],
    ]) {
      const depth = (y: number) => wall.ray(new Ray(new Vector3(x, y, 1), new Vector3(0, 0, -1)))!.point.z
      const rise = (y: number) => depth(y - 0.009) - depth(y + 0.009)
      assert.ok(rise(lip) > 0.02 && rise(below) < 0.003)
      const shelf = wall.contact(x, lip, false)
      const flat = wall.contact(x, below, false)
      assert.ok(shelf.purchase > 0.75 && (shelf.grip === 'crimp' || shelf.grip === 'ledge'))
      assert.ok(flat.purchase < 0.44, `${wall.face} ${x}, ${below}: ${flat.grip} ${flat.purchase}`)
      assert.ok(Math.abs(flat.point.z - depth(below)) < 0.00001)
      assert.equal(flat.point.y, below)
    }
  }
})

test('a deep hand jam belongs to the slot and not to the smooth rock beside it', () => {
  const jam = rock.contact(-0.28, 1.052, false)
  const beside = rock.contact(-0.256, 1.052, false)
  assert.ok(beside.point.z - jam.point.z > 0.03)
  assert.ok(jam.grip === 'jam' && jam.purchase >= 0.81)
  assert.ok(beside.grip !== 'jam' && beside.purchase < 0.44)
})

test('the steep unbroken side of the blade takes a flat palm, not a jam', () => {
  const x = 0.916
  for (const y of [1.296, 1.306, 1.316, 1.326, 1.336]) {
    const { point, purchase, grip } = pillar.contact(x, y, false)
    assert.ok(pillar.height(x - 0.024, y) < point.z - 0.05)
    assert.ok(pillar.height(x + 0.024, y) > point.z + 0.05)
    assert.equal(grip, 'none')
    assert.ok(purchase < 0.16)
  }
})

test('a narrow upturned rim still catches the fingers when the stone above it projects forward again', () => {
  for (const wall of [rock, pillar]) {
    const h = wall.height
    const x = 0.5,
      y = 1.316
    assert.ok(h(x, y - 0.009) - h(x, y + 0.009) > 0.019)
    assert.ok(h(x, y + 0.022) - h(x, y) > 0.03)
    assert.ok(wall.contact(x, y, false).purchase > 0.8)
    assert.ok(wall.contact(0.56, 1.323, false).purchase < 0.44)
  }
})

function traceRim(samples: number, height: (along: number, across: number) => number) {
  let rise = 0,
    ripple = 0
  for (let mm = 0; mm < samples; mm++) {
    const t = mm / 1000
    rise += height(t, -0.015) - height(t, 0.015)
    for (const side of [-0.008, 0.008]) {
      const between = (height(t - 0.005, side) + height(t + 0.005, side)) / 2
      ripple += Math.abs(height(t, side) - between)
    }
  }
  return { rise: rise / samples, ripple: ripple / (2 * samples) }
}

test('small diagonal shelves keep their rise without centimetre steps along either rim', () => {
  const rising = traceRim(400, (t, offset) => rock.height(0.47 + t, 2.6286 + 0.257 * t + offset))
  const falling = traceRim(170, (t, offset) => rock.height(0.48 + t, 1.476 - 0.17 * t + offset))
  for (const rim of [rising, falling]) {
    assert.ok(rim.rise > 0.022, JSON.stringify(rim))
    assert.ok(rim.ripple < 0.0006, JSON.stringify(rim))
  }
})

test('the slanting edge of the hand crack stays deep without a sawtooth lip', () => {
  const rim = traceRim(135, (t, offset) => rock.height(-0.27 + 0.443 * t + offset, 1.42 + t))
  assert.ok(rim.rise > 0.049, JSON.stringify(rim))
  assert.ok(rim.ripple < 0.0012, JSON.stringify(rim))
})

test('the crest of the diagonal hold turns sharply enough for fingertips along most of its length', () => {
  let sharp = 0
  for (let i = 0; i < 40; i++) {
    const x = 0.475 + i * 0.01
    const edge = 2.68 + (x - 0.67) * 0.257
    let lip = 0
    for (let mm = -12; mm <= 8; mm++) {
      const y = edge + mm / 1000
      lip = Math.max(lip, rock.height(x, y) - rock.height(x, y + 0.007))
    }
    if (lip > 0.018) sharp++
  }
  assert.ok(sharp >= 26, `only ${sharp} of 40 sections have a sharp lip`)
})

test('the granite rib beside the route stands out from the slab and breaks into a steep side face', () => {
  for (const y of [0.62, 1.34, 2.06]) {
    const slab = rock.height(0.72, y)
    let crest = slab,
      drop = 0
    for (let i = 80; i <= 190; i++) {
      const x = i / 100
      const z = rock.height(x, y)
      crest = Math.max(crest, z)
      drop = Math.max(drop, z - rock.height(x + 0.04, y))
    }
    assert.ok(crest - slab > 0.15 && drop > 0.045, JSON.stringify({ y, crest, slab, drop }))
  }
})

test('finger contact agrees with visible triangles between samples on both slopes and the crack', () => {
  const ray = new Ray(new Vector3(), new Vector3(0, 0, -1))
  for (let i = 0; i < 100; i++) {
    const t = (i + 0.5) / 100
    for (const [x, y] of [
      [0.47 + 0.4 * t, 2.63 + 0.103 * t],
      [0.48 + 0.17 * t, 1.476 - 0.029 * t],
      [-0.27 + 0.06 * t, 1.42 + 0.135 * t],
      [0.72 + 1.18 * t, 1.21 + 0.46 * t],
    ]) {
      ray.origin.set(x, y, 1)
      const hit = rock.ray(ray)
      assert.ok(hit && hit.point.distanceTo(rock.contact(x, y, false).point) < 1e-5)
    }
  }
})

test('the local weather scan carries two slopes, fracture detail and a sparse independent growth mask', async () => {
  const photo = sharp('public/stone/weather.webp')
  const { width, height } = await photo.metadata()
  assert.ok(width === height && width >= 2048)
  const { channels } = await photo.stats()
  assert.equal(channels.length, 4)
  for (const channel of channels.slice(0, 3))
    assert.ok(channel.stdev > 15 && Math.abs(channel.mean - 128) < 12)
  assert.ok(channels[3].mean < 100 && channels[3].max > 220)
})
