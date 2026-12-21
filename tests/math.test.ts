import assert from 'node:assert/strict'
import test from 'node:test'
import { clamp, mix, ramp } from '../src/geology'

test('clamp respects default and explicit bounds', () => {
  assert.equal(clamp(-2), 0)
  assert.equal(clamp(0.4), 0.4)
  assert.equal(clamp(3), 1)
  assert.equal(clamp(-5, -2, 7), -2)
  assert.equal(clamp(2.25, -2, 7), 2.25)
  assert.equal(clamp(99, -2, 7), 7)
})

test('mix interpolates and extrapolates linearly', () => {
  assert.equal(mix(2, 10, 0), 2)
  assert.equal(mix(2, 10, 0.25), 4)
  assert.equal(mix(2, 10, 1), 10)
  assert.equal(mix(2, 10, -0.5), -2)
  assert.equal(mix(2, 10, 1.5), 14)
})

test('ramp clamps outside and smooths through interval', () => {
  assert.equal(ramp(0, 1, -0.2), 0)
  assert.equal(ramp(0, 1, 0), 0)
  assert.equal(ramp(0, 1, 0.25), 0.15625)
  assert.equal(ramp(0, 1, 0.5), 0.5)
  assert.equal(ramp(0, 1, 0.75), 0.84375)
  assert.equal(ramp(0, 1, 1), 1)
  assert.equal(ramp(0, 1, 3), 1)
})
