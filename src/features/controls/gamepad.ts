import { Vector2 } from 'three'
import type { Limb } from '../../core/rig'
import type { GearAction } from '../protection'

const deadzone = 0.22

const enum Axis {
  leftX = 0,
  leftY = 1,
  rightX = 2,
  rightY = 3,
}

const enum Button {
  a = 0,
  b = 1,
  x = 2,
  y = 3,
  lb = 4,
  rb = 5,
  back = 8,
  start = 9,
  up = 12,
  down = 13,
  left = 14,
  right = 15,
}

function mapped(pad: Gamepad | null): pad is Gamepad {
  return !!pad && pad.connected && pad.mapping === 'standard'
}

function button(pad: Gamepad, index: Button) {
  return !!pad.buttons[index]?.pressed
}

function radial(x: number, y: number) {
  const magnitude = Math.hypot(x, y)
  if (magnitude <= deadzone) return { x: 0, y: 0, active: false }
  const scaled = (magnitude - deadzone) / (1 - deadzone)
  const factor = scaled / magnitude
  return { x: x * factor, y: y * factor, active: true }
}

function quadrant(x: number, yUp: number): Limb {
  if (yUp >= 0) return x < 0 ? 0 : 1
  return x < 0 ? 2 : 3
}

export class ClimbingPad {
  readonly move = new Vector2()
  readonly look = new Vector2()
  gear: GearAction | null = null
  camera = false
  height = 0

  private _selecting = false
  private _pick: Limb | null = null
  private _grip = false
  private _cancel = false
  private _rest = false
  private _scope = false
  private _push = false
  private _pause = false
  private _restart = false
  private _connected = false
  private _active = false

  private selectedPad = ''
  private primed = false
  private previous: boolean[] = []
  private pickLatch: Limb | null = null
  private blockMoveUntilNeutral = false

  get selecting() {
    return this._selecting
  }
  get pick() {
    return this._pick
  }
  get grip() {
    return this._grip
  }
  get cancel() {
    return this._cancel
  }
  get rest() {
    return this._rest
  }
  get scope() {
    return this._scope
  }
  get push() {
    return this._push
  }
  get pause() {
    return this._pause
  }
  get restart() {
    return this._restart
  }
  get connected() {
    return this._connected
  }
  get active() {
    return this._active
  }

  reset() {
    this.move.set(0, 0)
    this.look.set(0, 0)
    this.gear = null
    this.camera = false
    this.height = 0
    this._selecting = false
    this._pick = null
    this._grip = false
    this._cancel = false
    this._rest = false
    this._scope = false
    this._push = false
    this._pause = false
    this._restart = false
    this._connected = false
    this._active = false
    this.selectedPad = ''
    this.primed = false
    this.previous.length = 0
    this.pickLatch = null
    this.blockMoveUntilNeutral = false
  }

  poll(pads: readonly (Gamepad | null)[]) {
    const pad = pads.find(mapped) ?? null
    if (!pad) {
      this.reset()
      return
    }

    const key = `${pad.index}:${pad.id}`
    if (key !== this.selectedPad) {
      this.selectedPad = key
      this.primed = false
      this.previous.length = 0
      this.pickLatch = null
      this.blockMoveUntilNeutral = false
    }

    this._connected = true
    this._pick = null
    this.gear = null
    this.camera = false

    const left = radial(pad.axes[Axis.leftX] ?? 0, pad.axes[Axis.leftY] ?? 0)
    const right = radial(pad.axes[Axis.rightX] ?? 0, pad.axes[Axis.rightY] ?? 0)
    this.look.set(right.x, right.y)

    this._selecting = button(pad, Button.rb)
    if (this._selecting && left.active) this.blockMoveUntilNeutral = true

    if (this._selecting) {
      this.move.set(0, 0)
      if (left.active) {
        const limb = quadrant(left.x, -left.y)
        if (this.pickLatch !== limb) this._pick = limb
        this.pickLatch = limb
      } else {
        this.pickLatch = null
      }
    } else {
      this.pickLatch = null
      if (this.blockMoveUntilNeutral && !left.active) this.blockMoveUntilNeutral = false
      if (this.blockMoveUntilNeutral) this.move.set(0, 0)
      else this.move.set(left.x, -left.y)
    }

    const pressed = (id: Button) => button(pad, id)
    const edge = (id: Button) => {
      const now = pressed(id)
      const was = this.previous[id] ?? now
      this.previous[id] = now
      return now && !was
    }

    if (!this.primed) {
      for (const id of [
        Button.a,
        Button.b,
        Button.x,
        Button.y,
        Button.lb,
        Button.rb,
        Button.back,
        Button.start,
        Button.up,
        Button.down,
        Button.left,
        Button.right,
      ]) {
        this.previous[id] = pressed(id)
      }
      this.primed = true
      this._grip = false
      this._rest = false
      this._pause = false
      this._restart = false
    } else {
      this._grip = edge(Button.x)
      this._rest = edge(Button.y)
      this._pause = edge(Button.start)
      this._restart = edge(Button.back)
      this.camera = edge(Button.right)
      const place = edge(Button.up),
        rest = edge(Button.down),
        clean = edge(Button.left)
      this.gear = place ? 'place' : rest ? 'rest' : clean ? 'clean' : null
    }

    this._cancel = pressed(Button.b)
    this._scope = pressed(Button.lb)
    this._push = pressed(Button.a)
    this.height = Number(pressed(Button.up)) - Number(pressed(Button.down))

    this._active = !!(
      this._pick !== null ||
      this.gear ||
      this.camera ||
      this._grip ||
      this._rest ||
      this._pause ||
      this._restart ||
      this._selecting ||
      this._cancel ||
      this._scope ||
      this._push ||
      left.active ||
      right.active
    )
  }
}
