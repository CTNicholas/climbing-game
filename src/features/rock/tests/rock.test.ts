import assert from 'node:assert/strict'
import test from 'node:test'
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
