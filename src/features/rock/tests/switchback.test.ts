import assert from 'node:assert/strict'
import test from 'node:test'
import { switchback } from '../../../../tests/granite'

const wall = switchback()

test('Switchback traverses one sloping sheet without rows of upright ribs flanking either line', () => {
  for (const centre of [-1.76, -0.51, 1.65]) {
    let high = 0
    let relief = 0
    for (let y = 0.08; y < 4.52; y += 0.04) {
      const left = wall.height(centre - 0.41, y)
      const right = wall.height(centre + 0.41, y)
      let peak = -Infinity
      for (let x = centre - 0.15; x < centre + 0.15; x += 0.025) peak = Math.max(peak, wall.height(x, y))
      if (peak > Math.max(left, right) + 0.113) high++
      if (Math.abs(left - right) > 0.064) relief++
    }
    assert.ok(high < 18, `vertical fin at ${centre} in ${high} sections`)
    assert.ok(relief > 17, `flat around ${centre} except in ${relief} sections`)
  }
})

test('Switchback leaves the panel directly above the middle stance without a usable handhold', () => {
  for (let i = -10; i <= 34; i++) {
    for (let j = 141; j <= 179; j++) {
      const x = i / 50
      const y = j / 50
      const hand = wall.contact(x, y, false)
      assert.ok(hand.purchase < 0.44, `found ${hand.grip} at ${x}, ${y}: ${hand.purchase}`)
    }
  }
})

test('Switchback has exposed edges down to the right and back up around the blank panel', () => {
  for (const [x, y] of [
    [0.59, 2.66],
    [0.987, 2.41],
    [1.328, 2.573],
    [1.113, 3.032],
    [0.866, 3.417],
    [0.396, 3.767],
  ]) {
    const hand = wall.contact(x, y, false)
    assert.ok(hand.grip === 'ledge' || hand.grip === 'crimp', `${x}, ${y}: ${hand.grip}`)
    assert.ok(hand.purchase >= 0.81, `${x}, ${y}: ${hand.purchase}`)
    assert.ok(wall.height(x, y - 0.02) - wall.height(x, y + 0.02) > 0.018, `${x}, ${y}`)
  }
})
