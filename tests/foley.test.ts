import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera } from 'three'
import { Foley } from '../src/foley'
import { Pose } from '../src/core/rig'

test('procedural audio draws unsigned fractions on both sides of 0.5', () => {
  const foley = new Foley()
  let sum = 0
  for (let i = 0; i < 100_000; i++) {
    const x = foley['rand']()
    assert.ok(x >= 0 && x < 1)
    sum += x
  }
  assert.ok(Math.abs(sum / 100_000 - 0.5) < 0.01)
})

// Record raw sample data and source starts without needing a sound device.
// This clock doesn't emulate DSP or advance while the test is idle.
const connect = (to: unknown) => to
const param = () => ({
  value: 0,
  cancelScheduledValues() {},
  setValueAtTime() {},
  linearRampToValueAtTime() {},
  setTargetAtTime() {},
})
class AudioClock {
  sampleRate = 48000
  currentTime = 0
  state = 'running'
  destination = {}
  listener = { setPosition() {}, setOrientation() {} }
  channels: Float32Array[] = []
  starts: number[] = []
  panners = 0
  async suspend() {
    this.state = 'suspended'
  }
  async resume() {
    this.state = 'running'
  }
  createBuffer(n: number, frames: number, rate: number) {
    const data = Array.from({ length: n }, () => new Float32Array(frames))
    this.channels.push(...data)
    return { numberOfChannels: n, duration: frames / rate, getChannelData: (i: number) => data[i] }
  }
  createBufferSource() {
    const logStart = () => this.starts.push(this.currentTime)
    return {
      connect,
      loop: false,
      playbackRate: param(),
      start() {
        if (!this.loop) logStart()
      },
    }
  }
  createGain() {
    return { connect, context: this, gain: param() }
  }
  createStereoPanner() {
    return { connect, pan: param() }
  }
  createPanner() {
    this.panners++
    return { connect, setPosition() {} }
  }
  createBiquadFilter() {
    return { connect, frequency: param(), Q: param() }
  }
  createDynamicsCompressor() {
    return { connect, threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }
  }
}

function setup() {
  const foley = new Foley(),
    clock = new AudioClock()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const window = {
    AudioContext: function () {
      return clock
    },
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: window })
  try {
    foley.unlock()
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
  assert.ok(clock.channels.length > 0)
  return { foley, clock }
}

test('noise loops and contact samples are bounded and centered', () => {
  const { clock } = setup()
  for (const data of clock.channels) {
    let sum = 0,
      peak = 0
    for (const value of data) {
      sum += value
      peak = Math.max(peak, Math.abs(value))
    }
    assert.ok(peak > 0.1 && peak <= 1)
    assert.ok(Math.abs(sum / data.length) < 0.0001)
  }
})

test('a loaded hang produces only spaced bird calls, even at high frame rates', () => {
  const { clock, foley } = setup()
  const camera = new PerspectiveCamera(),
    pose = new Pose()
  const buffers = clock.channels.length,
    panners = clock.panners
  for (let frame = 0; frame < 144 * 120; frame++) {
    clock.currentTime = frame / 144
    foley.update(camera, pose, 1 / 144, 0.45, 727)
  }
  const calls = clock.starts
  assert.ok(calls[0] >= 7 && calls[0] < 15.1)
  assert.ok(calls.length >= 4 && calls.length <= 9)
  for (let i = 1; i < calls.length; i++) assert.ok(calls[i] - calls[i - 1] >= 14)

  const before = calls.length
  for (let i = 0; i < 200; i++) foley.play('gear', pose.pelvis)
  assert.equal(calls.length, before + 1)
  foley.mute(true)
  clock.currentTime += 60
  foley.play('gear', pose.pelvis)
  foley.update(camera, pose, 0.05, 0.45, 727)
  foley.mute(false)
  foley.update(camera, pose, 0.05, 0.45, 727)
  foley.pause(true)
  foley.play('catch', pose.tie)
  assert.equal(calls.length, before + 1)
  foley.pause(false)
  foley.play('gear', pose.pelvis)
  assert.equal(calls.length, before + 2)
  assert.equal(clock.channels.length, buffers)
  assert.equal(clock.panners, panners)
})
