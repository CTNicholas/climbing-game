import assert from 'node:assert/strict'
import test from 'node:test'
import { ClimbingPad } from '../src/gamepad'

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
    buttons: Array.from({ length: 12 }, () => ({ pressed: false, touched: false, value: 0 })),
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

test('selection emits one pick event and blocks move until neutral', () => {
  const input = new ClimbingPad()
  const pad = makePad()
  setButton(pad, 5, true) // RB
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

  setButton(pad, 5, false) // release RB, stick still deflected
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

  setButton(pad, 0, true) // A push
  setButton(pad, 1, true) // B cancel
  setButton(pad, 2, true) // X grip edge
  setButton(pad, 3, true) // Y rest edge
  setButton(pad, 4, true) // LB scope
  setButton(pad, 8, true) // Back restart edge
  setButton(pad, 9, true) // Start pause edge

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
  setButton(replug, 9, true) // held at connect should not edge
  input.poll([asGamepad(replug)])
  assert.equal(input.pause, false)
  setButton(replug, 9, false)
  input.poll([asGamepad(replug)])
  setButton(replug, 9, true)
  input.poll([asGamepad(replug)])
  assert.equal(input.pause, true)
})
