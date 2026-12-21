import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera } from 'three'
import { Foley } from '../foley'
import { Pose } from '../../../core/rig'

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

const connect = (to: unknown) => to
const param = () => ({
  value: 0,
  cancelScheduledValues() {},
  setValueAtTime() {},
  linearRampToValueAtTime() {},
  setTargetAtTime(value: number) {
    this.value = value
  },
})
class AudioClock {
  sampleRate = 48000
  currentTime = 0
  state = 'running'
  destination = {}
  listener = { setPosition() {}, setOrientation() {} }
  channels: Float32Array[] = []
  starts: number[] = []
  gains: ReturnType<typeof param>[] = []
  panners = 0
  connects = 0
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
      connect: (to: unknown) => {
        this.connects++
        return connect(to)
      },
      loop: false,
      playbackRate: param(),
      start() {
        if (!this.loop) logStart()
      },
    }
  }
  createGain() {
    const gain = param()
    this.gains.push(gain)
    return {
      connect: (to: unknown) => {
        this.connects++
        return connect(to)
      },
      context: this,
      gain,
    }
  }
  createStereoPanner() {
    return {
      connect: (to: unknown) => {
        this.connects++
        return connect(to)
      },
      pan: param(),
    }
  }
  createPanner() {
    this.panners++
    return {
      connect: (to: unknown) => {
        this.connects++
        return connect(to)
      },
      setPosition() {},
    }
  }
  createBiquadFilter() {
    return {
      connect: (to: unknown) => {
        this.connects++
        return connect(to)
      },
      frequency: param(),
      Q: param(),
    }
  }
  createDynamicsCompressor() {
    return {
      connect: (to: unknown) => {
        this.connects++
        return connect(to)
      },
      threshold: param(),
      knee: param(),
      ratio: param(),
      attack: param(),
      release: param(),
    }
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

test('constructing foley prepares context without connecting before unlock', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const clocks: AudioClock[] = []
  const window = {
    AudioContext: function () {
      const clock = new AudioClock()
      clocks.push(clock)
      return clock
    },
  }
  Object.defineProperty(globalThis, 'window', { configurable: true, value: window })
  try {
    const foley = new Foley()
    assert.equal(clocks.length, 1)
    const [clock] = clocks
    assert.equal(clock.connects, 0)
    assert.equal(clock.starts.length, 0)
    assert.equal(clock.channels.length > 0, true)
    foley.unlock()
    assert.equal(clocks.length, 1)
    assert.ok(clock.connects > 0)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else Reflect.deleteProperty(globalThis, 'window')
  }
})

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

test('danger briefly ducks the valley under a single double beat; airflow drives breath, not chest volume', () => {
  const { clock, foley } = setup()
  const camera = new PerspectiveCamera(),
    pose = new Pose()
  const tick = (panic: number) => {
    pose.panic = panic
    clock.currentTime += 0.04
    foley.update(camera, pose, 0.04, 0.4, 0)
  }
  pose.breath = 1
  tick(0)
  const [, wind, valley, breath] = clock.gains
  const calm = { wind: wind.value, valley: valley.value }
  assert.equal(breath.value, 0)
  pose.airflow = 1
  tick(0)
  assert.ok(breath.value > 0)
  for (let i = 0; i < 36; i++) tick(1)
  assert.ok(wind.value < calm.wind * 0.5 && valley.value < calm.valley * 0.5)
  assert.equal(clock.starts.length, 1)
  tick(0)
  assert.ok(valley.value > calm.valley * 0.8)
  foley.mute(true)
  tick(1)
  assert.equal(clock.starts.length, 1)
  foley.mute(false)
  tick(0.7)
  assert.equal(clock.starts.length, 2)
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
