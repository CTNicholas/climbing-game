import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { fireEvent, getByRole } from '@testing-library/dom'
import { JSDOM } from 'jsdom'
import { Belay } from '../src/features/rope'
import { CameraRig } from '../src/features/camera'
import { Climb } from '../src/features/climbing'
import { Foley } from '../src/features/sound'
import { Input } from '../src/input'
import { rock, station } from './granite'

function boot() {
  const htmlPath = fileURLToPath(new URL('../index.html', import.meta.url))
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
  return { dom, input }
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
