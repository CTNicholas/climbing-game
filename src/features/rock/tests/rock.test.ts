import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { Ray, Vector3 } from 'three'
import { rock } from '../../../../tests/granite'

type Sample = { x: number; y: number; purchase: number; grip: string; point: Vector3 }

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
