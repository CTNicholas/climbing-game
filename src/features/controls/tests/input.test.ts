import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fireEvent, getByRole } from '@testing-library/dom'
import { JSDOM } from 'jsdom'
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

test('releasing a quick drag lets the trailing shoe finish at that spot without another click', () => {
  const { dom, canvas, input, game, rig } = boot()
  const tick = () => {
    input.step(1 / 120)
    game.tick()
    rig.update(game.pose, 1 / 120)
  }
  for (let i = 0; i < 120; i++) tick()
  const shoe = game.pose.limbs[2]
  const from = rig.project(shoe.tip)
  const goal = rock.contact(-0.4, 0.47, true).point
  const to = rig.project(goal)
  const start = { pointerId: 1, clientX: from.x, clientY: from.y, button: 0 }
  const end = { ...start, clientX: to.x, clientY: to.y }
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
