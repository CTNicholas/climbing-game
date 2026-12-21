import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fireEvent, getByRole, queryByRole } from '@testing-library/dom'
import { JSDOM } from 'jsdom'
import type { Vector3 } from 'three'
import { Belay } from '../../rope'
import { CameraRig } from '../../camera'
import { Climb } from '../../climbing'
import { Foley } from '../../sound'
import { Input } from '../input'
import { rock, station } from '../../../../tests/granite'

function boot() {
  const htmlPath = fileURLToPath(new URL('../../../../index.html', import.meta.url))
  const html = readFileSync(htmlPath, 'utf8')
  const dom = new JSDOM(html, { url: 'http://localhost/' })
  Object.defineProperty(globalThis, 'window', { value: dom.window, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'document', {
    value: dom.window.document,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, 'navigator', {
    value: dom.window.navigator,
    configurable: true,
    writable: true,
  })
  Object.defineProperty(globalThis, 'innerWidth', { value: 1280, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'innerHeight', { value: 800, configurable: true, writable: true })
  Object.defineProperty(dom.window.navigator, 'getGamepads', { value: () => [], configurable: true })

  const canvas = dom.window.document.querySelector('canvas')
  if (!(canvas instanceof dom.window.HTMLCanvasElement)) throw new Error('missing canvas')
  const dialog = dom.window.document.querySelector('dialog')
  if (!(dialog instanceof dom.window.HTMLDialogElement)) throw new Error('missing dialog')
  canvas.focus = () => {}
  canvas.setPointerCapture = () => {}
  canvas.hasPointerCapture = () => false
  canvas.releasePointerCapture = () => {}
  dialog.showModal = () => {
    dialog.setAttribute('open', '')
  }
  dialog.close = () => {
    dialog.removeAttribute('open')
  }

  const game = new Climb(rock, new Belay(rock.height, station))
  const rig = new CameraRig(rock, game.pose)
  const sound = new Foley()
  const input = new Input(canvas, game, rig, sound, () => game.reset())
  return { dom, input, game, rig, canvas }
}

test('help button opens and closes paused dialog', () => {
  const { dom, input } = boot()
  const help = getByRole(dom.window.document.body, 'button', { name: /pause and show controls/i })
  const dialog = dom.window.document.querySelector('dialog')
  if (!(dialog instanceof dom.window.HTMLDialogElement)) throw new Error('missing dialog')
  const back = dom.window.document.getElementById('back')
  if (!(back instanceof dom.window.HTMLButtonElement)) throw new Error('missing back button')
  assert.equal(input.paused, false)
  assert.equal(dialog.open, false)
  fireEvent.click(help)
  assert.equal(dialog.open, true)
  assert.equal(input.paused, true)
  fireEvent.click(back)
  assert.equal(dialog.open, false)
  assert.equal(input.paused, false)
  dom.window.close()
})

test('gear shortcuts show only temporary feedback and do not repeat or run in the menu', () => {
  const { input, dom, game } = boot()
  const calls: string[] = []
  input.onGear = (action) => {
    calls.push(action)
    return { ok: true, message: 'Cam placed' }
  }
  const press = (code: string, repeat = false) => fireEvent.keyDown(dom.window.document, { code, repeat })
  press('KeyG')
  press('KeyG', true)
  press('KeyT')
  press('KeyB')
  assert.deepEqual(calls, ['place', 'rest', 'clean'])
  const notice = document.getElementById('notice')!
  assert.match(notice.textContent!, /Cam placed/)
  game.time += 4
  input.draw()
  assert.ok(notice.classList.contains('fade'))
  press('KeyH')
  press('KeyG')
  assert.equal(calls.length, 3)
  dom.window.close()
})

test('sound toggle updates from button and keyboard', () => {
  const { dom } = boot()
  const help = getByRole(dom.window.document.body, 'button', { name: /pause and show controls/i })
  const back = dom.window.document.getElementById('back')
  const audio = dom.window.document.getElementById('audio')
  if (!(back instanceof dom.window.HTMLButtonElement)) throw new Error('missing back button')
  if (!(audio instanceof dom.window.HTMLButtonElement)) throw new Error('missing audio button')
  fireEvent.click(help)
  fireEvent.click(audio)
  assert.equal(audio.textContent, 'Sound off')
  fireEvent.click(audio)
  assert.equal(audio.textContent, 'Sound on')
  fireEvent.click(back)
  fireEvent.keyDown(dom.window.document, { code: 'KeyM', key: 'm' })
  assert.equal(audio.textContent, 'Sound off')
  fireEvent.keyDown(dom.window.document, { code: 'KeyM', key: 'm' })
  assert.equal(audio.textContent, 'Sound on')
  dom.window.close()
})

test('pause state follows blur focus and visibility transitions', () => {
  const { dom, input } = boot()
  assert.equal(input.paused, false)
  dom.window.onblur?.(new dom.window.FocusEvent('blur'))
  assert.equal(input.paused, true)
  dom.window.onfocus?.(new dom.window.FocusEvent('focus'))
  assert.equal(input.paused, false)
  Object.defineProperty(dom.window.document, 'hidden', { value: true, configurable: true })
  dom.window.document.onvisibilitychange?.(new dom.window.Event('visibilitychange'))
  assert.equal(input.paused, true)
  Object.defineProperty(dom.window.document, 'hidden', { value: false, configurable: true })
  dom.window.document.onvisibilitychange?.(new dom.window.Event('visibilitychange'))
  assert.equal(input.paused, false)
  dom.window.close()
})

test('empty left drag, middle-button drag and plain wheel are inert', () => {
  const { dom, canvas, game, rig } = boot()
  const start = rig.camera.position.clone()
  const before = rig.camera.quaternion.clone()
  for (const button of [0, 1]) {
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 18, clientY: 18, button })
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 280, clientY: 192, button })
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 280, clientY: 192, button })
  }
  fireEvent.wheel(canvas, { deltaY: 240, deltaMode: 0, timeStamp: 20 })
  rig.update(game.pose, 0)
  assert.ok(rig.camera.position.distanceTo(start) < 0.000001)
  assert.ok(1 - Math.abs(rig.camera.quaternion.dot(before)) < 0.000001)
  dom.window.close()
})

function onWall() {
  const { dom, canvas, input, game, rig } = boot()
  const tick = (count = 1) => {
    for (let i = 0; i < count; i++) {
      input.step(1 / 120)
      game.tick()
      rig.update(game.pose, 1 / 120)
    }
  }
  const at = (point: Vector3) => {
    const { x, y } = rig.project(point)
    return { pointerId: 1, clientX: x, clientY: y, button: 0 }
  }
  tick(120)
  return { dom, canvas, input, game, rig, tick, at }
}

test('releasing a quick drag lets the trailing shoe finish at that spot without another click', () => {
  const { dom, canvas, input, game, tick, at } = onWall()
  const shoe = game.pose.limbs[2]
  const goal = rock.contact(-0.4, 0.47, true).point
  const start = at(shoe.tip)
  const end = at(goal)
  fireEvent.pointerDown(canvas, start)
  fireEvent.pointerMove(canvas, end)
  for (let i = 0; i < 12; i++) tick()
  assert.equal(input.steering.live, 2)
  assert.ok(!shoe.contact && shoe.tip.distanceTo(goal) > 0.3)
  fireEvent.pointerUp(canvas, end)
  fireEvent.pointerMove(canvas, start)
  const previous = shoe.tip.clone()
  for (let i = 0; i < 100; i++) {
    tick()
    const speed = Math.hypot(shoe.tip.x - previous.x, shoe.tip.y - previous.y) * 120
    assert.ok(speed < 2.4, `shoe sped up on release: ${speed} m/s`)
    previous.copy(shoe.tip)
  }
  assert.ok(shoe.contact && shoe.tip.distanceTo(goal) < 0.008)
  assert.equal(game.moves, 1)
  assert.equal(game.falls, 0)
  dom.window.close()
})

test('clicking to place a trailing limb ends pointer control immediately and keeps the clicked spot', () => {
  const { dom, canvas, input, game, rig, tick, at } = onWall()
  const shoe = game.pose.limbs[2]
  const goal = rock.contact(-0.4, 0.47, true).point
  const start = at(shoe.tip)
  const end = at(goal)
  fireEvent.pointerDown(canvas, start)
  fireEvent.pointerUp(canvas, start)
  assert.equal(game.moving, null)
  fireEvent.pointerMove(canvas, end)
  tick(8)
  assert.ok(rig.locked && input.steering.live === 2 && shoe.tip.distanceTo(goal) > 0.3)
  fireEvent.pointerDown(canvas, end)
  fireEvent.pointerUp(canvas, end)
  assert.equal(input.steering.live, null)
  assert.ok(!rig.locked && !shoe.contact)
  fireEvent.pointerMove(canvas, start)
  tick(100)
  assert.ok(shoe.contact && shoe.tip.distanceTo(goal) < 0.008)
  assert.equal(game.moves, 1)
  dom.window.close()
})

test('releasing beyond arm span ends the drag at the wall instead of following the next mouse move', () => {
  const { dom, canvas, input, game, rig, tick, at } = onWall()
  const arm = game.pose.limbs[1]
  const start = at(arm.tip)
  const far = at(rock.contact(1.41, 2.12, false).point)
  fireEvent.pointerDown(canvas, start)
  fireEvent.pointerMove(canvas, far)
  tick(54)
  const stop = arm.tip.clone()
  assert.ok(input.steering.live === 1 && !arm.contact)
  fireEvent.pointerUp(canvas, far)
  fireEvent.pointerMove(canvas, start)
  assert.equal(input.steering.live, null)
  assert.ok(!rig.locked)
  tick(120)
  assert.ok(game.supports[1].touch && !arm.hang && arm.tip.distanceTo(stop) < 0.18)
  assert.equal(game.moving, null)
  assert.equal(game.moves, 0)
  dom.window.close()
})

test('a single click after steering to the limit ends the move even if the key is still down', () => {
  for (const [i, select, code] of [
    [2, 'KeyA', 'KeyW'],
    [1, 'KeyD', 'KeyD'],
  ] as const) {
    const { dom, canvas, input, game, tick } = onWall()
    fireEvent.keyDown(document, { code: 'Space' })
    fireEvent.keyDown(document, { code: select })
    fireEvent.keyUp(document, { code: select })
    fireEvent.keyUp(document, { code: 'Space' })
    fireEvent.keyDown(document, { code })
    tick(240)
    assert.equal(input.steering.live, i)
    const stop = game.pose.limbs[i].tip.clone()
    const click = { pointerId: 1, clientX: 80, clientY: 90, button: 0 }
    fireEvent.pointerDown(canvas, click)
    fireEvent.pointerUp(canvas, click)
    assert.equal(input.steering.live, null)
    tick(140)
    fireEvent.keyUp(document, { code })
    assert.equal(game.moving, null)
    assert.ok(game.supports[i].touch && game.pose.limbs[i].tip.distanceTo(stop) < 0.18, `limb ${i}`)
    dom.window.close()
  }
})

test('a second drag released before the first lands runs once, unless cancelled', () => {
  for (const cancel of [false, true]) {
    const { dom, canvas, input, game, tick, at } = onWall()
    const first = rock.contact(-0.4, 0.47, true).point
    const second = rock.contact(0.405, 0.67, true).point
    const [, , left, right] = game.pose.limbs
    const start = right.tip.clone()
    for (const [shoe, goal] of [
      [left, first],
      [right, second],
    ] as const) {
      fireEvent.pointerDown(canvas, at(shoe.tip))
      fireEvent.pointerMove(canvas, at(goal))
      tick(6)
      fireEvent.pointerUp(canvas, at(goal))
    }
    assert.ok(!left.contact && right.contact && input.steering.live === null)
    if (cancel) fireEvent.keyDown(document, { code: 'Escape', key: 'Escape' })
    fireEvent.pointerMove(canvas, at(start))
    tick(170)
    assert.ok(left.contact && left.tip.distanceTo(first) < 0.008)
    assert.ok(right.contact && right.tip.distanceTo(cancel ? start : second) < 0.008)
    assert.equal(game.moves, cancel ? 1 : 2)
    assert.equal(game.moving, null)
    assert.equal(input.steering.live, null)
    dom.window.close()
  }
})

test('letting go away from the wall releases just that hand and unlocks the pointer', () => {
  const { dom, canvas, input, game, rig, tick, at } = onWall()
  const arm = game.pose.limbs[1]
  const off = { pointerId: 1, clientX: 3600, clientY: -900, button: 0 }
  fireEvent.pointerDown(canvas, at(arm.tip))
  fireEvent.pointerMove(canvas, off)
  fireEvent.pointerUp(canvas, off)
  fireEvent.pointerMove(canvas, at(arm.tip))
  tick(90)
  assert.ok(arm.hang > 0.9 && !game.supports[1].touch && !rig.locked)
  assert.equal(input.steering.live, null)
  assert.equal(game.pose.limbs.filter((c) => c.contact).length, 3)
  dom.window.close()
})

test('only deliberate limb selection shows a name; grips, misses and releases have no targeting overlay', () => {
  const { dom, input, game } = boot()
  fireEvent.keyDown(document, { code: 'Space' })
  fireEvent.keyDown(document, { code: 'KeyW' })
  input.draw()
  const selection = document.getElementById('selection')
  assert.ok(selection && !selection.hidden && selection.textContent === 'Left hand')
  fireEvent.keyUp(document, { code: 'KeyW' })
  fireEvent.keyUp(document, { code: 'Space' })
  for (const [x, y] of [
    [0.225, 1.594],
    [0.198, 1.66],
    [1.75, 4.7],
    [0.198, 1.66],
  ]) {
    input.steering.point(rock.contact(x, y, false))
    for (let k = 0; k < 40; k++) game.tick()
    input.draw()
    assert.ok(selection.hidden)
    assert.equal(document.querySelector('#mark, [data-state]'), null)
    assert.ok(document.getElementById('notice')!.classList.contains('fade'))
  }
  assert.ok(input.steering.grip())
  for (let k = 0; k < 100; k++) game.tick()
  input.draw()
  assert.ok(selection.hidden)
  assert.equal(document.querySelector('#mark, [data-state]'), null)
  dom.window.close()
})

test('hold feedback clears on a new reach, lost contact, camera change or pause, without replaying', () => {
  const { dom, input, game, rig } = boot()
  const marks = () => queryByRole(document.body, 'img', { name: /medium hold/i })
  const draw = () => {
    input.draw()
    return marks()
  }
  const place = () => {
    input.reset()
    rig.reset(game.pose)
    input.placed(0, 'medium')
    for (let k = 0; k < 20; k++) game.tick()
    assert.ok(draw())
  }
  place()
  input.steering.select(3)
  input.steering.point(rock.contact(0.131, 0.237, true))
  assert.equal(draw(), null)
  place()
  game.letGo()
  assert.equal(draw(), null)
  place()
  rig.camera.rotateY(Math.PI)
  rig.camera.updateMatrixWorld()
  assert.equal(draw(), null)
  for (const code of ['KeyP', 'KeyH']) {
    place()
    fireEvent.keyDown(document, { code })
    assert.equal(marks(), null)
    fireEvent.keyDown(document, { code })
    assert.equal(draw(), null)
  }
  place()
  input.reset()
  assert.equal(draw(), null)
  dom.window.close()
})

test('free camera consumes walking input, Escape returns to climbing, and the pause panel can toggle it', () => {
  const { dom, input, game, rig } = boot()
  const press = (code: string, key = '') => fireEvent.keyDown(dom.window.document, { code, key })
  const start = rig.camera.position.clone()
  press('KeyP')
  press('KeyW')
  for (let i = 0; i < 60; i++) {
    input.step(1 / 120)
    rig.update(game.pose, 1 / 120)
  }
  assert.ok(rig.free && rig.camera.position.distanceTo(start) > 0.4)
  assert.equal(game.moving, null)
  press('Escape', 'Escape')
  assert.ok(!rig.free && !input.paused)
  press('KeyH')
  fireEvent.click(getByRole(dom.window.document.body, 'button', { name: /free camera/i }))
  assert.ok(!input.paused && rig.free)
  dom.window.close()
})
