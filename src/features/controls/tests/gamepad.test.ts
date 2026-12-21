import assert from 'node:assert/strict'
import test from 'node:test'
import { ClimbingPad } from '../gamepad'

type MutablePad = {
  id: string
  index: number
  connected: boolean
  mapping: GamepadMappingType
  axes: number[]
  buttons: { pressed: boolean; touched: boolean; value: number }[]
}

function makePad(id = 'Pad', index = 0): MutablePad {
  return {
    id,
    index,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 })),
  }
}

function setButton(pad: MutablePad, index: number, pressed: boolean) {
  const button = pad.buttons[index]
  button.pressed = pressed
  button.touched = pressed
  button.value = pressed ? 1 : 0
}

function asGamepad(pad: MutablePad): Gamepad {
  return pad as unknown as Gamepad
}

test('directional pad handles cams, the rope and cleaning once per press, never on attachment', () => {
  const input = new ClimbingPad()
  const pad = makePad()
  const poll = () => input.poll([asGamepad(pad)])
  setButton(pad, 12, true)
  poll()
  assert.equal(input.gear, null)
  setButton(pad, 12, false)
  poll()
  for (const [button, action] of [
    [12, 'place'],
    [13, 'rest'],
    [14, 'clean'],
  ] as const) {
    setButton(pad, button, true)
    poll()
    assert.equal(input.gear, action)
    assert.ok(input.active)
    poll()
    assert.equal(input.gear, null)
    setButton(pad, button, false)
    poll()
  }
})

test('radial deadzone filters noise and maps movement/look axes', () => {
  const input = new ClimbingPad()
  const pad = makePad()

  pad.axes[0] = 0.08
  pad.axes[1] = -0.1
  pad.axes[2] = 0.07
  pad.axes[3] = 0.09
  input.poll([asGamepad(pad)])
  assert.equal(input.connected, true)
  assert.equal(input.active, false)
  assert.equal(input.move.lengthSq(), 0)
  assert.equal(input.look.lengthSq(), 0)

  pad.axes[0] = 0.9
  pad.axes[1] = -0.8
  pad.axes[2] = 0.4
  pad.axes[3] = 0.6
  input.poll([asGamepad(pad)])
  assert.ok(input.active)
  assert.ok(input.move.x > 0)
  assert.ok(input.move.y > 0)
  assert.ok(input.look.x > 0)
  assert.ok(input.look.y > 0)
})

test('free flight toggles once per right press while altitude stays continuous', () => {
  const input = new ClimbingPad()
  const pad = makePad()
  const poll = () => input.poll([asGamepad(pad)])
  poll()
  setButton(pad, 15, true)
  poll()
  assert.ok(input.camera && input.active)
  setButton(pad, 12, true)
  poll()
  assert.ok(!input.camera && input.height === 1)
  poll()
  assert.equal(input.height, 1)
  setButton(pad, 12, false)
  setButton(pad, 13, true)
  poll()
  assert.equal(input.height, -1)
  input.reset()
  assert.equal(input.height, 0)
})

test('selection emits one pick event and blocks move until neutral', () => {
  const input = new ClimbingPad()
  const pad = makePad()
  setButton(pad, 5, true)
  pad.axes[0] = -0.7
  pad.axes[1] = -0.8

  input.poll([asGamepad(pad)])
  assert.equal(input.selecting, true)
  assert.equal(input.pick, 0)
  assert.equal(input.move.lengthSq(), 0)

  input.poll([asGamepad(pad)])
  assert.equal(input.pick, null)

  pad.axes[0] = 0.75
  pad.axes[1] = -0.7
  input.poll([asGamepad(pad)])
  assert.equal(input.pick, 1)

  setButton(pad, 5, false)
  input.poll([asGamepad(pad)])
  assert.equal(input.pick, null)
  assert.equal(input.move.lengthSq(), 0)

  input.poll([asGamepad(pad)])
  assert.equal(input.move.lengthSq(), 0)

  pad.axes[0] = 0
  pad.axes[1] = 0
  input.poll([asGamepad(pad)])
  assert.equal(input.move.lengthSq(), 0)

  pad.axes[0] = 0.8
  input.poll([asGamepad(pad)])
  assert.ok(input.move.x > 0)
})

test('button edge and hold semantics survive reset/reconnect', () => {
  const input = new ClimbingPad()
  const pad = makePad('Primary', 0)

  input.poll([asGamepad(pad)])

  setButton(pad, 0, true)
  setButton(pad, 1, true)
  setButton(pad, 2, true)
  setButton(pad, 3, true)
  setButton(pad, 4, true)
  setButton(pad, 8, true)
  setButton(pad, 9, true)

  input.poll([asGamepad(pad)])
  assert.equal(input.push, true)
  assert.equal(input.cancel, true)
  assert.equal(input.scope, true)
  assert.equal(input.grip, true)
  assert.equal(input.rest, true)
  assert.equal(input.pause, true)
  assert.equal(input.restart, true)

  input.poll([asGamepad(pad)])
  assert.equal(input.grip, false)
  assert.equal(input.rest, false)
  assert.equal(input.pause, false)
  assert.equal(input.restart, false)

  input.reset()
  input.poll([asGamepad(pad)])
  assert.equal(input.push, true)
  assert.equal(input.cancel, true)
  assert.equal(input.scope, true)
  assert.equal(input.grip, false)
  assert.equal(input.rest, false)
  assert.equal(input.pause, false)
  assert.equal(input.restart, false)

  input.poll([null])
  assert.equal(input.connected, false)
  assert.equal(input.active, false)

  const replug = makePad('Replug', 1)
  setButton(replug, 9, true)
  input.poll([asGamepad(replug)])
  assert.equal(input.pause, false)
  setButton(replug, 9, false)
  input.poll([asGamepad(replug)])
  setButton(replug, 9, true)
  input.poll([asGamepad(replug)])
  assert.equal(input.pause, true)
})
