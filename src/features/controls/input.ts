import { Vector2, Vector3 } from 'three'
import { clamp } from '../../core/math'

import { limbs, type Limb } from '../../core/rig'
import { ClimbingPad } from './gamepad'
import { DeveloperMenu, type Clock } from './developer'
import { nearFingertips } from './fingertips'
import { HoldMarks } from './hold-marks'
import { coveredLimbs, overClimber } from './hover'
import { Steering, type Climb, type HoldQuality } from '../climbing'
import type { CameraRig } from '../camera'
import type { GearAction } from '../protection'
import type { Foley } from '../sound'

const bindings = ['KeyW', 'KeyD', 'KeyA', 'KeyS']
const names = ['Left hand', 'Right hand', 'Left foot', 'Right foot']
const screen = new Vector3(),
  midpoint = new Vector3()
const element = (id: string) => document.getElementById(id)!
type Action = 'look' | 'limb' | 'lean' | 'grip' | 'back' | 'turn'

export class Input {
  onGear?: (action: GearAction, hand?: 0 | 1) => { ok: boolean; message: string }
  private dialog = document.querySelector('dialog')!
  private help = element('help')
  private hint = element('hint')
  private readout = element('readout')
  private notice = element('notice')
  private noticeUntil = 0
  private selection = element('selection')
  private readonly marks = new HoldMarks()
  private key = new Set<string>()
  private pad = new ClimbingPad()
  private developer?: DeveloperMenu
  private padMode = false
  private padBack = false
  private padPush = false
  private padAvailable = !!navigator.getGamepads
  readonly steering: Steering
  private active: Action | null = null
  private touch: Limb | null = null
  private pointing = false
  private armed = false
  private waitFor: 'neutral' | { landing: Limb; clickAt?: number } | null = null
  private spaceGrip: Limb | null = null
  private shiftTap = false
  private tap = ''
  private ignoreBack = false
  private backTime = 0
  private wheelTime = -1
  private id = -1
  private cursor = new Vector2(-1, -1)
  private down = new Vector2()
  private readonly grabOffset = new Vector2()
  private muted = false
  private message = ''
  private interacted = false
  private suspended = false
  private pointerInside = false
  get paused() {
    return this.dialog.open || this.suspended
  }
  get showOutlines() {
    return (
      this.pointerInside &&
      !this.active &&
      !this.armed &&
      !this.padMode &&
      !this.paused &&
      !this.rig.free &&
      !this.rig.scoping &&
      !this.rig.firstPerson &&
      this.game.moving === null &&
      this.game.canSteer &&
      overClimber(this.game.pose, this.rig.camera, this.cursor)
    )
  }
  get outlineMask() {
    return this.showOutlines ? coveredLimbs(this.game.pose, this.rig.camera) : 0
  }
  constructor(
    private canvas: HTMLCanvasElement,
    private game: Climb,
    private rig: CameraRig,
    private sound: Foley,
    private restart: () => void,
    clock?: Clock,
  ) {
    if (clock) this.developer = new DeveloperMenu(clock, canvas, () => this.reset())
    this.steering = new Steering(game, (...args) => nearFingertips(game.wall, rig, ...args))
    this.help.hidden = this.hint.hidden = false
    canvas.oncontextmenu = (e) => e.preventDefault()
    canvas.onpointerdown = (e) => this.begin(e)
    canvas.onpointermove = (e) => this.move(e)
    canvas.onpointerup = (e) => this.end(e)
    canvas.onpointerleave = () => {
      this.pointerInside = false
    }
    canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
      if (e.pointerId === this.id) this.clear()
    }
    canvas.onwheel = (e) => {
      this.shiftTap = false
      e.preventDefault()
      if (this.paused || this.rig.free || !e.deltaY) return
      if (this.key.has('Space')) {
        if (this.wheelTime < 0 || e.timeStamp - this.wheelTime > 105) {
          const draw = this.game.drawing
          if (draw) this.choose(draw.hand === 0 ? 1 : 0)
          else this.choose(((this.steering.selected + 4 + Math.sign(e.deltaY)) % 4) as Limb)
          this.wheelTime = e.timeStamp
        }
      }
    }
    window.onkeydown = (e) => this.press(e)
    window.onkeyup = (e) => {
      if (e.code === 'KeyF' && this.key.has(e.code) && !this.paused && !this.rig.free) this.game.push()
      this.key.delete(e.code)
      if (e.code === 'KeyE') this.game.setRelaxing(false)
      if (e.code === 'ShiftLeft' && this.shiftTap) {
        this.shiftTap = false
        if (!this.active && !this.paused && !this.rig.free && !this.rig.scoping) this.back(true)
      }
      if (e.code === 'Space' && this.spaceGrip !== null) {
        const limb = this.spaceGrip
        this.spaceGrip = null
        if (!this.active && !this.game.drawing && this.steering.live === limb) this.finish()
      }
      if (!bindings.some((k) => this.key.has(k)) && !this.pad.move.lengthSq()) this.neutral()
    }
    window.onblur = () => {
      this.clear()
      this.suspended = true
      this.sound.pause(true)
    }
    window.onfocus = () => {
      this.suspended = false
      this.sound.pause(this.paused)
    }
    document.onvisibilitychange = () => {
      if (document.hidden) this.clear()
      this.suspended = document.hidden
      this.sound.pause(this.paused)
    }
    this.help.onclick = () => this.menu()
    element('back').onclick = () => this.menu()
    element('roam').onclick = () => {
      this.menu()
      this.toggleCamera()
    }
    element('audio').onclick = () => this.toggleSound()
    this.dialog.oncancel = (e) => {
      e.preventDefault()
      this.menu()
    }
    this.dialog.onclick = (e) => {
      if (e.target === this.dialog) {
        const b = this.dialog.getBoundingClientRect()
        if (e.clientX < b.x || e.clientX > b.right || e.clientY < b.y || e.clientY > b.bottom) this.menu()
      }
    }
  }

  private menu() {
    this.clear()
    this.sound.unlock()
    if (this.dialog.open) {
      this.dialog.close()
      this.canvas.focus()
    } else {
      this.dialog.showModal()
    }
    this.sound.pause(this.paused)
  }
  private toggleSound() {
    this.muted = !this.muted
    this.sound.mute(this.muted)
    element('audio').textContent = this.muted ? 'Sound off' : 'Sound on'
  }
  private settle() {
    if (!this.game.canRelax) return
    this.clear()
    this.key.add('KeyE')
    this.game.setRelaxing(true)
    this.interacted = true
    this.noticeUntil = 0
  }
  private toggleCamera() {
    this.clear()
    this.waitFor = 'neutral'
    this.rig.toggleFree()
    element('roam').textContent = this.rig.free ? 'Back to climber' : 'Free camera'
    if (this.rig.free) {
      this.notify(
        this.padMode
          ? 'Sticks to fly and turn · ↑ ↓ for height · → to return'
          : 'WASD to fly · Q / E for height · Drag to look · P to return',
        4,
      )
    } else this.noticeUntil = 0
  }
  private clear() {
    this.active = this.touch = null
    this.pointing = this.armed = this.padBack = this.padPush = false
    this.spaceGrip = null
    this.shiftTap = false
    this.waitFor = null
    this.tap = ''
    this.backTime = 0
    const pointer = this.id
    this.id = -1
    if (pointer !== -1 && this.canvas.hasPointerCapture(pointer)) this.canvas.releasePointerCapture(pointer)
    this.key.clear()
    this.pad.reset()
    this.rig.locked = this.rig.scoping = false
    this.game.charging = false
    this.game.setRelaxing(false)
    this.steering.cancel()
    this.selection.hidden = true
    this.marks.clear()
    this.canvas.removeAttribute('data-aim')
  }
  reset() {
    this.clear()
    this.steering.reset()
    this.restart()
    element('roam').textContent = 'Free camera'
    this.message = ''
    this.noticeUntil = 0
    this.notice.classList.add('fade')
    this.readout.hidden = true
  }
  private device(pad: boolean) {
    if (this.padMode === pad) return
    this.padMode = pad
    this.message = 'device'
    element('keys').hidden = pad
    element('buttons').hidden = !pad
  }
  private choose(i: Limb, source: 'keys' | 'grab' | 'pad' = 'keys') {
    if (!this.game.canSteer) return
    this.spaceGrip = null
    const draw = this.game.drawing
    if (draw) {
      if (draw.passing || draw.hand === i || (i !== 0 && i !== 1)) return
      if (this.game.passCam(i)) this.noticeUntil = 0
      else this.notify('Can’t pass from this stance · keep a good handhold within reach')
      return
    }
    if (this.mouseLanding) this.waitFor = null
    this.steering.select(i)
    if (source !== 'grab') this.grabOffset.set(0, 0)
    this.armed = source !== 'pad'
    this.pointing = false

    this.rig.locked = this.armed && this.game.status === 'caught'
    this.interacted = true
  }
  private get mouseLanding() {
    return this.waitFor !== 'neutral' && this.waitFor?.clickAt !== undefined
  }
  private neutral() {
    if (!this.mouseLanding) this.waitFor = null
  }
  private finish(click = false) {
    this.spaceGrip = null
    if (this.game.drawing) return this.gear('place')
    const landing = this.steering.live
    if (!this.steering.release(this.pointing)) return
    const held = !this.pointing && !this.pad.move.lengthSq() && bindings.some((k) => this.key.has(k))
    this.waitFor = 'neutral'
    if (landing !== null) {
      if (held) this.waitFor = { landing }
      else if (click) this.waitFor = { landing, clickAt: this.game.moves }
    }
    this.rig.locked = this.pointing = this.armed = false
  }
  private offsetFrom(point: Vector3) {
    this.rig.project(point, screen)
    this.grabOffset.set(screen.x, screen.y).sub(this.cursor)
  }
  private back(adjust = false) {
    this.spaceGrip = null
    if (!adjust && this.mouseLanding) {
      this.waitFor = 'neutral'
      this.backTime = 0
      return
    }
    const landing = this.waitFor && this.waitFor !== 'neutral' ? this.waitFor.landing : null
    const aim = adjust && this.steering.reopen(landing ?? this.closest())
    if (aim) {
      this.offsetFrom(aim)
      this.interacted = true
    } else this.steering.cancel(true)
    this.rig.locked = this.pointing = this.armed = !!aim
    this.waitFor = 'neutral'
    this.backTime = 0
  }
  placed(i: Limb, quality: HoldQuality) {
    this.marks.show(i, quality, this.game.time)
  }
  notify(message: string, duration = 2.7) {
    this.notice.textContent = message
    this.noticeUntil = this.game.time + duration
    this.notice.classList.remove('fade')
    this.interacted = true
  }
  private gear(action: GearAction) {
    if (!this.game.canSteer && this.game.status !== 'resting') return
    const hand = this.steering.manual
    const result = this.onGear?.(action, hand === 0 || hand === 1 ? hand : undefined)
    if (!result) return
    if (result.ok) {
      const draw = this.game.drawing
      if (draw) {
        this.steering.select(draw.hand)
        this.grabOffset.set(0, 0)
        this.armed = this.rig.locked = this.pointing = true
        this.notify(
          this.padMode
            ? 'X / □ to place · RB / R1 + stick to pass'
            : 'Click a crack to place · Space + W / D to pass',
        )
        return
      }
      this.clear()
      this.waitFor = 'neutral'
    }
    const clip = this.padMode ? '↑' : 'G'
    const rest = this.padMode ? '↓' : 'T'
    const hint =
      result.message === 'Cam placed'
        ? ` · ${clip} to clip`
        : result.message === 'Rope clipped'
          ? ` · ${rest} to rest`
          : result.message === 'Resting on the rope'
            ? ` · ${rest} to climb`
            : ''
    this.notify(result.message + hint)
  }
  private press(e: KeyboardEvent) {
    if (e.code !== 'ShiftLeft' && !e.repeat) this.shiftTap = false
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (!this.paused && this.developer?.key(e)) return
    if (this.dialog.open && (e.key === 'Escape' || document.activeElement?.tagName === 'INPUT')) return
    if (e.code === 'KeyH' || e.key === '?' || e.key === 'Escape') {
      e.preventDefault()
      if (e.repeat) return
      this.device(false)
      if (e.key === 'Escape' && this.rig.free) this.toggleCamera()
      else if (
        e.key === 'Escape' &&
        (this.steering.manual !== null || this.steering.live !== null || this.active)
      )
        this.clear()
      else this.menu()
      return
    }
    if (this.paused || e.code.startsWith('Arrow')) return
    if (e.code === 'Space' || e.code === 'Tab') e.preventDefault()
    if (e.repeat) return
    this.device(false)
    this.key.add(e.code)
    this.sound.unlock()
    if (e.code === 'KeyP') return this.toggleCamera()
    if (e.code === 'KeyM') return this.toggleSound()
    if (this.rig.free) return
    if (e.code === 'KeyE') return this.settle()
    if (e.code === 'KeyR') return this.reset()
    if (e.code === 'KeyG' || e.code === 'KeyT' || e.code === 'KeyB')
      return this.gear(e.code === 'KeyG' ? 'place' : e.code === 'KeyT' ? 'rest' : 'clean')
    if (!this.active && (e.code === 'KeyV' || e.code === 'KeyC')) {
      this.rig.locked = false
      if (e.code === 'KeyV') this.rig.pov(this.game.pose)
      else this.rig.front()
      return
    }
    if (!this.game.canSteer) return
    if (e.code === 'KeyX') {
      this.clear()
      this.game.letGo()
    } else if (e.code === 'KeyF') {
      this.game.charging = true
    } else if (!this.active) {
      const id = bindings.indexOf(e.code) as Limb | -1
      if (e.code === 'ShiftLeft') this.shiftTap = !this.rig.scoping && !this.key.has('Space')
      if (e.code === 'KeyQ') this.game.shakeOut()
      if (e.code === 'Space') {
        this.wheelTime = -1
        this.spaceGrip = this.game.drawing || this.rig.scoping ? null : this.steering.live
      }
      if (id !== -1 && this.key.has('Space')) {
        this.choose(id)
        this.waitFor = 'neutral'
      } else if (id !== -1 && !this.waitFor) this.tap = e.code
    }
  }

  private target(i: Limb) {
    const x = this.cursor.x + this.grabOffset.x
    const y = this.cursor.y + this.grabOffset.y
    const hit = this.rig.pick(x, y)?.point
    if (!hit || Math.abs(hit.x) > 1.8 || hit.y < -2.3 || hit.y > 5.65) return null
    const wall = this.game.wall
    const patch = wall.contact(hit.x, hit.y, i >= 2)
    if (Math.abs(hit.z - patch.point.z) < 0.019) return patch
    const width = clamp(innerHeight * 0.004, 2, 6)
    for (const radius of [width, width * 2, width * 3]) {
      for (const [dx, dy] of [
        [0, -radius],
        [0, radius],
        [-radius, 0],
        [radius, 0],
      ]) {
        const rim = this.rig.pick(x + dx, y + dy)?.point
        if (
          rim &&
          rim.distanceToSquared(hit) < 0.075 ** 2 &&
          Math.abs(rim.z - wall.height(rim.x, rim.y)) < 0.001
        )
          return wall.contact(rim.x, rim.y, i >= 2)
      }
    }
    return patch
  }
  private closest() {
    let pick: Limb | null = null,
      range = clamp(innerHeight * 0.06, 30, 61)
    for (const i of limbs) {
      const c = this.game.pose.limbs[i]
      for (const fraction of [0.12, 0.59, 0.9]) {
        midpoint.lerpVectors(c.tip, c.end, fraction)
        this.rig.project(midpoint, screen)
        const d = Math.hypot(screen.x - this.cursor.x, screen.y - this.cursor.y)
        if (d < range && Math.abs(screen.z) < 1) {
          pick = i
          range = d
        }
      }
    }
    return pick
  }
  private begin(e: PointerEvent) {
    this.shiftTap = false
    if (this.paused || this.id !== -1 || e.button === 1) return
    this.device(false)
    this.canvas.focus()
    this.sound.unlock()
    this.canvas.setPointerCapture(e.pointerId)
    this.id = e.pointerId
    this.cursor.set(e.clientX, e.clientY)
    this.down.copy(this.cursor)
    this.pointerInside = true
    this.touch = null
    if (this.rig.free) this.active = 'turn'
    else if (this.rig.scoping || e.altKey) this.active = 'look'
    else if (!this.game.canSteer) this.active = e.button === 2 ? 'turn' : 'look'
    else if (e.button === 2) this.active = 'back'
    else if (e.shiftKey) this.active = 'lean'
    else if (this.pointing || this.steering.live !== null) this.active = 'grip'
    else if ((this.touch = this.closest()) !== null) {
      this.offsetFrom(this.game.pose.limbs[this.touch].tip)
      this.active = 'limb'
      this.interacted = true
    } else this.active = 'look'
  }
  private follow() {
    const i = this.steering.selected
    const patch = this.target(i)
    if (!this.pointing && this.active !== 'limb' && !this.steering.canAim(i, patch)) return
    this.rig.locked = this.pointing = this.steering.point(patch)
  }
  private move(e: PointerEvent) {
    if (this.paused || (this.id !== -1 && e.pointerId !== this.id)) return
    this.pointerInside = true
    const dx = e.clientX - this.cursor.x,
      dy = e.clientY - this.cursor.y
    if (!this.active && this.pointing && !this.rig.locked && !this.game.drawing) {
      const move = this.game.movements[this.steering.selected]
      if (move?.hovering && this.steering.manual === null && Math.hypot(dx, dy) <= 3) return
      if (move?.target) this.offsetFrom(move.target.point)
    }
    this.cursor.set(e.clientX, e.clientY)
    if (!dx && !dy) return
    if (this.active === 'back' && this.cursor.distanceTo(this.down) > 5) {
      this.active = 'turn'
      this.rig.locked = false
      this.backTime = 0
    }
    if (this.active === 'turn') {
      this.rig.turn(dx * 0.005, dy * 0.005)
      this.interacted = true
    } else if (this.active === 'limb') {
      if (!this.pointing) {
        if (this.cursor.distanceTo(this.down) <= 3) return
        this.choose(this.touch!, 'grab')
      }
      if (this.armed) this.follow()
    } else if (this.active === 'lean') {
      this.game.lean.set(
        clamp((e.clientX - this.down.x) / 115, -1, 1),
        clamp((this.down.y - e.clientY) / 115, -1, 1),
      )
    } else if (this.game.drawing && (!this.active || this.active === 'grip')) {
      this.armed = true
      this.follow()
    } else if (!this.active && this.armed && !this.key.has('Space') && !this.rig.scoping) {
      this.follow()
    }
  }
  private end(e: PointerEvent) {
    if (e.pointerId !== this.id) return
    this.move(e)
    if (this.active === 'back') this.back(true)
    else if (this.active === 'grip') this.finish(e.pointerType !== 'touch')
    else if (this.active === 'limb' && this.pointing) this.finish()
    else if (this.active === 'limb' && this.touch !== null) this.choose(this.touch, 'grab')
    this.touch = this.active = null
    this.id = -1
    this.canvas.releasePointerCapture(e.pointerId)
    if (e.pointerType === 'touch') this.pointerInside = false
  }

  poll(_dt: number) {
    if (this.suspended || !this.padAvailable) return
    const pad = this.pad,
      connected = pad.connected
    try {
      pad.poll(navigator.getGamepads())
    } catch {
      this.padAvailable = false
      return
    }
    if (!pad.connected) {
      if (connected && this.padMode) {
        this.clear()
        this.device(false)
      }
      return
    }
    if (pad.active) this.device(true)
    if (pad.pause) {
      this.menu()
      return
    }
    if (this.paused) return
    if (pad.camera) return this.toggleCamera()
    if (this.rig.free) return
    if (pad.restart) {
      this.reset()
      return
    }
    if (pad.gear) return this.gear(pad.gear)
    if (!this.game.canSteer) return
    if (pad.pick !== null) this.choose(pad.pick, 'pad')
    if (pad.grip) this.finish()
    if (pad.rest) this.game.shakeOut()
    if (pad.push && !this.padPush) this.game.charging = true
    if (!pad.push && this.padPush) this.game.push()
    if (!pad.cancel) this.ignoreBack = false
    if (!pad.cancel && this.padBack) this.back()
    this.padPush = pad.push
    this.padBack = pad.cancel && !this.ignoreBack
  }

  step(dt: number) {
    const tap = this.tap
    this.tap = ''
    const has = (key: string) => Number(this.key.has(key) || tap === key)
    const x = has('KeyD') - has('KeyA') + this.pad.move.x,
      y = has('KeyW') - has('KeyS') + this.pad.move.y
    const turn = has('KeyL') - has('KeyJ') + this.pad.look.x,
      tilt = has('KeyK') - has('KeyI') + this.pad.look.y
    if (turn || tilt) this.rig.turn(turn * dt * 2.05, tilt * dt * 1.6)
    if (this.rig.free) {
      this.noticeUntil -= dt
      const up = has('KeyE') - has('KeyQ') + this.pad.height
      this.rig.fly(x, up, y, dt, !!(has('ShiftLeft') || has('ShiftRight') || this.pad.push))
      return
    }
    if (this.game.status === 'falling' && (this.armed || this.rig.locked)) this.clear()
    this.rig.scoping = this.key.has('Tab') || this.pad.scope
    if (!this.game.canSteer) return
    if (this.active !== 'lean') this.game.lean.setScalar(0)
    if (this.active === 'back' || this.padBack) {
      this.backTime += dt
      if (this.backTime >= 0.6) {
        this.ignoreBack = this.padBack
        this.clear()
        this.game.letGo()
      }
      return
    }
    if (!x && !y) this.neutral()
    if (
      has('KeyE') &&
      !x &&
      !y &&
      !this.active &&
      !this.game.charging &&
      !this.game.lean.lengthSq() &&
      this.game.moving === null &&
      this.steering.manual === null
    )
      this.game.setRelaxing(true)
    if (this.key.has('Space') || this.pad.selecting) {
      this.waitFor = 'neutral'
      return
    }
    if (this.waitFor && this.waitFor !== 'neutral' && this.game.moving === null) {
      const { landing, clickAt } = this.waitFor
      this.waitFor = null
      if (clickAt !== undefined) {
        if (!this.active && !this.rig.scoping && !x && !y && this.game.moves > clickAt)
          this.armed = this.pointing = this.steering.offerNext()
      } else if (!this.game.pose.limbs[landing].contact || this.steering.selected === landing)
        this.waitFor = 'neutral'
    }
    if (this.waitFor || this.active || this.rig.scoping) return
    if (x || y) {
      this.interacted = true
      this.armed = this.pointing = this.rig.locked = false
    }
    this.steering.drive(x, y, dt)
    const i = this.steering.live
    if (i !== null && (x || y) && !turn && !tilt) this.rig.follow(this.game.pose.limbs[i].tip, dt)
    if (i !== null && this.armed && !this.pointing) this.rig.locked = this.pointing = true
  }
  draw() {
    const { status, time, needsReset } = this.game
    this.developer?.update(this.game.pose)
    const ready = this.game.canSteer && !this.paused && !this.rig.free
    if (ready) this.marks.draw(this.game, this.rig)
    else this.marks.clear()
    this.notice.classList.toggle(
      'fade',
      time >= this.noticeUntil ||
        (!this.rig.free && (status === 'sent' || status === 'caught' || needsReset)),
    )
    const i = this.steering.live
    const choosing =
      ready && !this.rig.scoping && ((this.key.has('Space') && this.spaceGrip === null) || this.pad.selecting)
    if (this.selection.hidden === choosing) this.selection.hidden = !choosing
    if (choosing) {
      const label = names[this.steering.selected]
      if (this.selection.textContent !== label) this.selection.textContent = label
    }
    const hover = !this.active && this.pointerInside && ready && !this.padMode ? this.closest() : null
    this.canvas.toggleAttribute('data-aim', this.pointing && ready && i !== null)
    this.canvas.toggleAttribute('data-limb', ready && hover !== null)
    const fade = choosing || this.interacted || time > 6.8 || status !== 'climbing'
    this.hint.classList.toggle('fade', fade)
    this.help.classList.toggle('fade', fade)
    let msg = ''
    if (!this.rig.free) {
      if (needsReset) msg = 'reset'
      else if (status === 'sent') msg = 'sent'
      else if (status === 'caught' && i === null) msg = 'caught'
      else if (ready && time >= this.noticeUntil && this.game.summit) msg = 'clip'
    }
    if (this.message !== msg) {
      this.message = msg
      this.readout.hidden = !msg
      const title = this.readout.firstElementChild!
      const detail = this.readout.lastElementChild!
      const reset = this.padMode ? 'Back' : 'R'
      if (msg === 'sent') {
        title.textContent = 'Piton clipped'
        detail.textContent = `${this.game.moves} placements  ·  ${reset} to climb again`
      } else if (msg === 'reset') {
        title.textContent = 'Off the wall'
        detail.textContent = `${reset} to reset`
      } else if (msg === 'caught') {
        title.textContent = 'On the rope'
        detail.textContent = `Reach back to the rock or press ${reset} to retry`
      } else {
        title.textContent = ''
        detail.textContent = msg === 'clip' ? `${this.padMode ? 'D-pad ↑' : 'G'} to clip the piton` : ''
      }
    }
  }
}
