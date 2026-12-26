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
import { Protection } from '../../protection'
import { Foley } from '../../sound'
import { Input } from '../input'
import { copperRift, rock, splitPillar, stationFor } from '../../../../tests/granite'
import { moves } from '../../../../tools/take.mjs'

function boot(wall = rock) {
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

  const rope = new Belay(wall.height, stationFor(wall))
  const game = new Climb(wall, rope)
  const rig = new CameraRig(wall, game.pose)
  const sound = new Foley()
  const input = new Input(canvas, game, rig, sound, () => game.reset())
  const gear = new Protection(game, rope)
  input.onGear = (action, hand) => gear.act(action, hand)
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
  assert.match(dialog.textContent, /one bar.*poor/i)
  assert.match(dialog.textContent, /click to advance/i)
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

test('the top holds offer a clip, D-pad up sends the pitch once and Back resets it', () => {
  const { dom, game, input } = boot()
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false }))
  const device = { connected: true, mapping: 'standard', axes: [0, 0], buttons }
  Object.defineProperty(navigator, 'getGamepads', { value: () => [device] })
  const tap = (index: number) => {
    buttons[index].pressed = true
    input.poll(0)
    buttons[index].pressed = false
    input.poll(0)
  }
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) game.tick()
    input.draw()
  }
  const readout = document.getElementById('readout')!
  game.reset(false, 'upper-right')
  input.poll(0)
  run(120)
  assert.ok(readout.hidden)
  for (const [limb, x, y] of moves.slice(-8)) {
    input.steering.select(limb)
    input.steering.point(rock.contact(x, y, limb >= 2))
    run(60)
    assert.ok(input.steering.grip())
    run(75)
  }
  assert.equal(game.status, 'climbing')
  assert.match(readout.textContent, /G.*clip.*piton/i)
  assert.ok(!readout.hidden && !input.steering.offerNext())
  tap(12)
  run(120)
  assert.equal(game.status, 'sent')
  assert.match(readout.textContent, /Piton clipped.*Back/i)
  assert.equal(game.moves, 8)
  tap(8)
  run(30)
  assert.equal(game.status, 'climbing')
  assert.ok(readout.hidden && !game.rope.clipped && !game.moves)
  dom.window.close()
})

test('an unprotected fall prompts for reset and rejects movement until R', () => {
  const { game, dom, input } = boot()
  const key = (code: string) => fireEvent.keyDown(document, { code })
  key('KeyX')
  for (let n = 0; n < 210; n++) game.tick()
  key('KeyW')
  input.step(1 / 120)
  input.draw()
  const readout = document.getElementById('readout')!
  assert.equal(game.moving, null)
  assert.ok(!readout.hidden)
  assert.match(readout.textContent, /R to reset/)
  assert.doesNotMatch(readout.textContent, /reach back/i)
  key('KeyR')
  input.draw()
  assert.ok(readout.hidden && !game.falls && !game.needsReset)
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

function onWall(wall = rock) {
  const { dom, canvas, input, game, rig } = boot(wall)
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

test('the climber rests only while E is held, settling again after a move and letting go when focus is lost', () => {
  const { dom, game, input, tick } = onWall(copperRift())
  const down = (code: string) => fireEvent.keyDown(document, { code })
  const up = (code: string) => fireEvent.keyUp(document, { code })
  assert.equal(document.getElementById('rest'), null)
  down('KeyE')
  tick(60)
  assert.ok(game.relaxing)
  up('KeyE')
  assert.equal(game.relaxing, false)

  down('KeyW')
  tick(30)
  assert.notEqual(input.steering.live, null)
  down('KeyE')
  tick(90)
  assert.ok(game.relaxing && input.steering.live === null && !game.moves)

  down('KeyA')
  tick(20)
  assert.ok(!game.relaxing && input.steering.live !== null)
  up('KeyA')
  tick(20)
  assert.ok(!game.relaxing && input.steering.live !== null)
  down('Escape')
  up('Escape')
  up('KeyE')
  tick(90)

  down('ArrowLeft')
  down('KeyE')
  tick(5)
  assert.equal(game.relaxing, true)
  fireEvent.blur(window)
  assert.equal(game.relaxing, false)
  tick(60)
  assert.equal(game.relaxing, false)
  dom.window.close()
})

test('arrow keys are left to the browser and no longer lean the climber', () => {
  const { dom, game, tick } = onWall()
  const start = game.pose.pelvis.clone()
  for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
    assert.ok(fireEvent.keyDown(document, { code, cancelable: true }))
    tick(60)
    assert.equal(game.lean.lengthSq(), 0)
    assert.ok(game.pose.pelvis.distanceTo(start) < 0.012)
    fireEvent.keyUp(document, { code })
  }
  assert.doesNotMatch(document.getElementById('keys')!.textContent, /Arrows/i)
  dom.window.close()
})

test('dragging directly onto a planted shoe matches the ledge without lifting the standing foot', () => {
  const { dom, game, canvas, at, tick } = onWall(copperRift())
  const [, , left, right] = game.pose.limbs
  const held = right.tip.clone()
  const target = at(held)
  fireEvent.pointerDown(canvas, at(left.tip))
  fireEvent.pointerMove(canvas, target)
  tick(95)
  assert.ok(!left.contact && right.contact && right.tip.equals(held))
  fireEvent.pointerUp(canvas, target)
  tick(150)
  assert.equal(game.moves, 1)
  assert.ok(left.contact && right.contact && right.tip.equals(held))
  assert.ok(left.tip.distanceTo(held) < 0.21 && left.tip.distanceTo(held) > 0.11)
  assert.equal(game.falls, 0)
  dom.window.close()
})

test('selecting the opposite hand or scrolling with Space passes a cam once without placing it', () => {
  const { dom, game, tick, canvas, input } = onWall(copperRift())
  const press = (code: string) => {
    fireEvent.keyDown(document, { code })
    fireEvent.keyUp(document, { code })
  }
  const choose = (code: string) => {
    fireEvent.keyDown(document, { code: 'Space' })
    press(code)
    fireEvent.keyUp(document, { code: 'Space' })
  }
  choose('KeyD')
  press('KeyG')
  tick(130)
  const draw = game.drawing!
  assert.equal(draw.hand, 1)
  choose('KeyA')
  choose('KeyD')
  assert.ok(!draw.passing)
  choose('KeyW')
  assert.ok(draw.passing)
  choose('KeyD')
  tick(144)
  assert.equal(input.steering.selected, 0)
  assert.equal(game.pose.limbs[0].cam, draw.slot)
  assert.ok(game.pose.limbs[1].contact)
  fireEvent.keyDown(document, { code: 'Space' })
  fireEvent.wheel(canvas, { deltaY: -120 })
  fireEvent.keyUp(document, { code: 'Space' })
  tick(144)
  assert.equal(game.drawing, draw)
  assert.equal(input.steering.selected, 1)
  assert.equal(game.pose.limbs[1].cam, draw.slot)
  assert.equal(game.moves, 0)
  press('ShiftLeft')
  tick(120)
  assert.ok(!game.drawing && game.pose.limbs.every((l) => l.contact && l.cam === null))
  choose('KeyW')
  press('KeyG')
  tick(120)
  choose('KeyD')
  assert.match(document.getElementById('notice')!.textContent!, /can’t pass/i)
  assert.ok(game.pose.limbs[1].contact && game.pose.limbs[0].cam !== null)
  dom.window.close()
})

test('a drag or click near a wrist or heel moves the fingers or toes by the pointer delta from the first pixel', () => {
  for (const [i, click, x, y] of [
    [0, false, 0.15, 1.04],
    [1, true, 0.335, 1.338],
    [2, false, -0.4, 0.47],
    [3, true, 0.47, 0.32],
  ] as const) {
    const { dom, canvas, game, tick, at } = onWall()
    const { tip, end } = game.pose.limbs[i]
    const from = at(tip)
    const grab = at(i < 2 ? tip.clone().lerp(end, 0.8) : end)
    const shift = (dx: number, dy: number) => ({
      ...grab,
      clientX: grab.clientX + dx,
      clientY: grab.clientY + dy,
    })
    const offset = Math.hypot(grab.clientX - from.clientX, grab.clientY - from.clientY)
    assert.ok(offset > (i < 2 ? 20 : 5), `limb ${i} has only ${offset} px of offset`)
    fireEvent.pointerDown(canvas, grab)
    if (click) fireEvent.pointerUp(canvas, grab)
    else fireEvent.pointerMove(canvas, shift(2, 0))
    assert.equal(game.moving, null)
    for (const [dx, dy] of [
      [5, -2],
      [10, -4],
    ]) {
      fireEvent.pointerMove(canvas, shift(dx, dy))
      const aim = at(game.movements[i]!.target!.point)
      const error = Math.hypot(aim.clientX - from.clientX - dx, aim.clientY - from.clientY - dy)
      assert.ok(error < 0.1, `limb ${i} jumped ${error} px`)
      tick(24)
    }
    const goal = rock.contact(x, y, i >= 2).point
    const destination = at(goal)
    const place = shift(destination.clientX - from.clientX, destination.clientY - from.clientY)
    fireEvent.pointerMove(canvas, place)
    if (click) fireEvent.pointerDown(canvas, place)
    fireEvent.pointerUp(canvas, place)
    tick(100)
    assert.ok(i < 2 ? game.supports[i].touch : game.pose.limbs[i].contact, `limb ${i} did not land`)
    assert.ok(tip.distanceTo(goal) < 0.001, `limb ${i} landed at ${tip.toArray()}`)
    dom.window.close()
  }
})

test('choosing by keyboard after a wrist click aims at the cursor without reusing the grab offset', () => {
  const { dom, canvas, game, at } = onWall()
  const grab = at(game.pose.limbs[0].end)
  fireEvent.pointerDown(canvas, grab)
  fireEvent.pointerUp(canvas, grab)
  fireEvent.keyDown(document, { code: 'Space' })
  fireEvent.keyDown(document, { code: 'KeyD' })
  fireEvent.keyUp(document, { code: 'KeyD' })
  fireEvent.keyUp(document, { code: 'Space' })
  const goal = rock.contact(0.335, 1.338, false).point
  fireEvent.pointerMove(canvas, at(goal))
  assert.ok(game.movements[1]!.target!.point.distanceTo(goal) < 0.001)
  dom.window.close()
})

test('right click lifts the last hand in place, lets the cursor steer from there, then returns to its earlier hold', () => {
  const wall = copperRift()
  const { dom, canvas, input, game, rig, tick, at } = onWall(wall)
  rig.front()
  tick(120)
  const hand = game.pose.limbs[1]
  const original = hand.tip.clone()
  const placed = wall.contact(0.335, 1.338, false).point
  fireEvent.pointerDown(canvas, at(original))
  fireEvent.pointerMove(canvas, at(placed))
  fireEvent.pointerUp(canvas, at(placed))
  tick(95)
  assert.ok(hand.contact && hand.tip.distanceTo(placed) < 0.001)
  assert.equal(game.moves, 1)
  const click = { pointerId: 1, clientX: 180, clientY: 260, button: 2 }
  fireEvent.pointerDown(canvas, click)
  fireEvent.pointerUp(canvas, click)
  tick(70)
  assert.equal(input.steering.live, 1)
  assert.ok(!hand.contact && !game.supports[1].touch && !hand.hang && !hand.load)
  assert.ok(Math.hypot(hand.tip.x - placed.x, hand.tip.y - placed.y) < 0.003)
  assert.ok(hand.tip.z - placed.z > 0.015 && hand.tip.z - placed.z < 0.04)
  const nudge = { ...click, clientX: 189, clientY: 255 }
  fireEvent.pointerMove(canvas, nudge)
  const aim = at(game.movements[1]!.target!.point)
  const before = at(placed)
  assert.ok(Math.hypot(aim.clientX - before.clientX - 9, aim.clientY - before.clientY + 5) < 0.1)
  tick(40)
  fireEvent.pointerDown(canvas, nudge)
  fireEvent.pointerUp(canvas, nudge)
  assert.equal(input.steering.live, null)
  assert.ok(!rig.locked)
  tick(110)
  assert.ok(hand.contact && hand.tip.equals(original))
  assert.equal(game.moves + game.falls, 0)
  dom.window.close()
})

test('right click lifts either shoe straight out from its new step, then returns it to its own previous step', () => {
  const wall = copperRift()
  const { dom, canvas, game, input, tick, at } = onWall(wall)
  const before = game.pose.limbs.map((c) => c.tip.clone())
  for (const [i, x, y] of [
    [2, -0.35, 0.46],
    [3, 0.51, 0.65],
  ] as const) {
    const point = at(wall.contact(x, y, true).point)
    fireEvent.pointerDown(canvas, at(before[i]))
    fireEvent.pointerMove(canvas, point)
    fireEvent.pointerUp(canvas, point)
    tick(105)
    assert.ok(game.pose.limbs[i].contact)
  }
  assert.equal(game.moves, 2)
  for (const i of [2, 3] as const) {
    const shoe = game.pose.limbs[i]
    const planted = shoe.tip.clone()
    const click = { ...at(planted), button: 2 }
    fireEvent.pointerDown(canvas, click)
    fireEvent.pointerUp(canvas, click)
    tick(78)
    assert.equal(input.steering.live, i)
    assert.ok(!shoe.contact && !game.supports[i].touch && !shoe.load)
    assert.ok(Math.hypot(shoe.tip.x - planted.x, shoe.tip.y - planted.y) < 0.001)
    assert.ok(shoe.tip.z > planted.z + 0.015 && shoe.tip.z < planted.z + 0.04)
    fireEvent.pointerDown(canvas, click)
    fireEvent.pointerUp(canvas, click)
    tick(130)
    assert.ok(shoe.contact && shoe.tip.equals(before[i]))
    assert.equal(game.moves, 3 - i)
    assert.equal(game.falls, 0)
  }
  dom.window.close()
})

test('every starting limb hovers over its exact spot without loading it, even at full leg span', () => {
  const wall = copperRift()
  for (const i of [0, 1, 2, 3] as const) {
    const { dom, canvas, input, game, tick, at } = onWall(wall)
    const limb = game.pose.limbs[i]
    const spot = limb.tip.clone()
    const click = { ...at(spot), button: 2 }
    fireEvent.pointerDown(canvas, click)
    fireEvent.pointerUp(canvas, click)
    tick(90)
    assert.equal(input.steering.live, i)
    assert.ok(!limb.contact && !game.supports[i].touch && !limb.load)
    assert.ok(Math.hypot(limb.tip.x - spot.x, limb.tip.y - spot.y) < 0.001, `limb ${i} drifted`)
    assert.ok(Math.abs(limb.tip.z - spot.z - 0.026) < 0.002, `limb ${i} clearance`)
    fireEvent.pointerDown(canvas, click)
    fireEvent.pointerUp(canvas, click)
    tick(110)
    assert.ok(limb.contact && limb.tip.equals(spot) && !game.moves && !game.falls)
    dom.window.close()
  }
})

test('a right click on either starting hand lifts just that hand; turning, cancelling and holding stay distinct', () => {
  const { dom, canvas, input, game, rig, tick, at } = onWall()
  for (const i of [0, 1] as const) {
    const origin = game.pose.limbs[i].tip.clone()
    const pointer = { ...at(origin), button: 2 }
    fireEvent.pointerDown(canvas, pointer)
    fireEvent.pointerUp(canvas, pointer)
    tick(50)
    assert.equal(input.steering.live, i)
    assert.ok(!game.pose.limbs[i].contact && game.pose.limbs[1 - i].contact)
    const eye = rig.camera.position.clone()
    const turned = { ...pointer, clientX: pointer.clientX + 45 }
    fireEvent.pointerDown(canvas, pointer)
    fireEvent.pointerMove(canvas, turned)
    fireEvent.pointerUp(canvas, turned)
    tick(75)
    assert.ok(rig.camera.position.distanceTo(eye) > 0.25)
    assert.equal(input.steering.live, i)
    const aim = at(origin)
    fireEvent.pointerMove(canvas, { ...turned, clientX: turned.clientX + 6 })
    assert.ok(Math.abs(at(game.movements[i]!.target!.point).clientX - aim.clientX - 6) < 0.2)
    fireEvent.pointerDown(canvas, turned)
    fireEvent.pointerUp(canvas, turned)
    tick(100)
    assert.ok(game.pose.limbs[i].tip.equals(origin) && game.pose.limbs[i].contact)
    assert.equal(game.moves, 0)
  }
  const hold = { ...at(game.pose.limbs[1].tip), button: 2 }
  fireEvent.pointerDown(canvas, hold)
  tick(79)
  fireEvent.pointerUp(canvas, hold)
  assert.ok(game.pose.falling && game.falls === 1 && input.steering.live === null)
  dom.window.close()
})

test('a hand a couple of pixels off a good lip settles onto the actual lip only on release', () => {
  for (const wall of [rock, splitPillar()]) {
    const { dom, canvas, game, rig, tick, at } = onWall(wall)
    rig.front()
    tick(150)
    const hand = game.pose.limbs[1]
    const weak = wall.contact(0.56, 1.323, false)
    assert.ok(weak.purchase < 0.44)
    const aim = at(weak.point)
    const tip = at(hand.tip)
    const grab = at(hand.end)
    const drop = {
      ...grab,
      clientX: grab.clientX + aim.clientX - tip.clientX,
      clientY: grab.clientY + aim.clientY - tip.clientY,
    }
    fireEvent.pointerDown(canvas, grab)
    fireEvent.pointerMove(canvas, drop)
    tick(8)
    assert.ok(game.movements[1]!.target!.point.distanceTo(weak.point) < 0.0001)
    fireEvent.pointerUp(canvas, drop)
    const point = game.movements[1]!.target!.point
    const end = at(point)
    const pixels = Math.hypot(end.clientX - aim.clientX, end.clientY - aim.clientY)
    assert.ok(pixels > 0 && pixels <= 3.01, `${wall.face}: corrected ${pixels} px`)
    assert.ok(point.distanceTo(weak.point) < 0.02)
    tick(110)
    assert.ok(hand.contact && hand.tip.equals(point))
    assert.ok(wall.contact(hand.tip.x, hand.tip.y, false).purchase >= 0.81)
    assert.equal(game.moves, 1)
    dom.window.close()
  }
})

test('clicks and drags settle all four limbs on better rock up to thirty pixels from the offset aim', () => {
  for (const [i, x, y, click] of [
    [0, 0, 1.54, false],
    [1, 0.36, 1.69, true],
    [2, -0.69, 0.28, true],
    [3, 0.3, 0.46, false],
  ] as const) {
    const { dom, canvas, game, rig, tick, at } = onWall()
    rig.front()
    tick(150)
    const limb = game.pose.limbs[i]
    const tip = at(limb.tip)
    const grab = at(limb.end)
    const weak = rock.contact(x, y, i >= 2)
    const aim = at(weak.point)
    const drop = {
      ...grab,
      clientX: grab.clientX + aim.clientX - tip.clientX,
      clientY: grab.clientY + aim.clientY - tip.clientY,
    }
    assert.ok(weak.purchase < (i < 2 ? 0.44 : 0.54))
    assert.ok(Math.hypot(drop.clientX - aim.clientX, drop.clientY - aim.clientY) > 5)
    fireEvent.pointerDown(canvas, grab)
    if (click) fireEvent.pointerUp(canvas, grab)
    fireEvent.pointerMove(canvas, drop)
    tick(8)
    if (click) fireEvent.pointerDown(canvas, drop)
    assert.ok(game.movements[i]!.target!.point.distanceTo(weak.point) < 0.0001)
    fireEvent.pointerUp(canvas, drop)
    const lip = game.movements[i]!.target!
    const end = at(lip.point)
    const pixels = Math.hypot(end.clientX - aim.clientX, end.clientY - aim.clientY)
    assert.ok(pixels >= 22 && pixels <= 30.001, `limb ${i} corrected ${pixels} px`)
    assert.ok(lip.purchase >= 0.81, `limb ${i} got ${lip.purchase}`)
    assert.equal(game.preview(i, lip), 'good')
    assert.ok(rig.pick(end.clientX, end.clientY)!.point.distanceTo(lip.point) < 0.001)
    if (i === 2) {
      const other = rig.pick(aim.clientX - 3, aim.clientY - 17)!.point
      assert.equal(game.preview(i, rock.contact(other.x, other.y, true)), 'good')
      assert.ok(other.z - weak.point.z > 0.06 && end.clientY > aim.clientY)
    }
    tick(110)
    assert.ok(limb.contact && limb.tip.equals(lip.point))
    assert.equal(game.moves, 1)
    dom.window.close()
  }
})

test('the radius is circular in CSS pixels, ignores obscured rock and bounds the search on misses', () => {
  for (const mode of ['diagonal', 'larger', 'obscured'] as const) {
    const wall = Object.create(rock) as typeof rock
    const { dom, input, game, rig, tick } = onWall(wall)
    rig.front()
    tick(150)
    if (mode === 'larger') {
      Object.assign(globalThis, { innerWidth: 1600, innerHeight: 1000 })
      rig.resize()
    }
    const weak = wall.contact(0.36, mode === 'diagonal' ? 1.715 : 1.69, false)
    const aim = rig.project(weak.point)
    const edge = wall.contact(0.316, 1.598, false)
    assert.equal(game.preview(1, edge), 'good')
    const near = rig.project(edge.point)
    assert.ok(Math.abs(near.x - aim.x) < 30)
    if (mode === 'diagonal') assert.ok(Math.abs(near.y - aim.y) < 30)
    assert.equal(Math.hypot(near.x - aim.x, near.y - aim.y) > 30, mode !== 'obscured')
    input.steering.select(1)
    input.steering.point(weak)
    let rays = 0
    let samples = 0
    const pick = rig.pick.bind(rig)
    rig.pick = (x, y) => {
      rays++
      if (mode === 'obscured' && y > aim.y + 10) return null
      return pick(x, y)
    }
    wall.contact = (x, y, foot) => {
      samples++
      return rock.contact(x, y, foot)
    }
    assert.ok(input.steering.release(true))
    assert.equal(game.movements[1]!.target, weak, mode)
    assert.ok(rays <= 64 && samples <= 400, `${mode}: ${rays} rays, ${samples} contacts`)
    dom.window.close()
  }
})

test('Space and the gamepad grip catch the nearer yellow foothold only when confirming the steered aim', () => {
  for (const pad of [false, true]) {
    const { dom, input, game, rig, tick } = onWall()
    rig.front()
    tick(150)
    const grip = { pressed: false }
    const device = { connected: true, mapping: 'standard', axes: [0, -1], buttons: [null, null, grip] }
    if (pad) {
      Object.defineProperty(navigator, 'getGamepads', { value: () => [device] })
      input.poll(0)
    } else fireEvent.keyDown(document, { code: 'KeyW' })
    tick(52)
    const move = game.movements[2]!
    const aimed = move.target!
    assert.ok(aimed.purchase < 0.54 && !move.commit)
    const before = rig.project(aimed.point)
    if (pad) {
      device.axes[1] = 0
      grip.pressed = true
      input.poll(0)
    } else {
      fireEvent.keyUp(document, { code: 'KeyW' })
      fireEvent.keyDown(document, { code: 'Space' })
      assert.equal(move.target, aimed)
      fireEvent.keyUp(document, { code: 'Space' })
    }
    const lip = move.target!
    assert.ok(move.commit && lip.purchase >= 0.54 && lip.purchase < 0.81, `${pad}: ${lip.purchase}`)
    const pixels = before.distanceTo(rig.project(lip.point))
    assert.ok(pixels > 15 && pixels < 25, `corrected ${pixels} px`)
    tick(90)
    assert.ok(game.pose.limbs[2].tip.equals(lip.point))
    assert.equal(game.moves, 1)
    dom.window.close()
  }
})

test('a poor hand takes the closest medium lip or the green part of that same edge', () => {
  for (const [wall, x, y, distance, green] of [
    [rock, 0.47, 1.44, 2, false],
    [rock, 0.28, 1.33, Math.SQRT2, true],
    [splitPillar(), 0.26, 1.23, 2, true],
  ] as const) {
    const { dom, canvas, game, rig, tick, at } = onWall(wall)
    rig.front()
    tick(150)
    const hand = game.pose.limbs[1]
    const weak = wall.contact(x, y, false)
    assert.ok(weak.purchase >= 0.16 && weak.purchase < 0.44)
    const aim = at(weak.point)
    fireEvent.pointerDown(canvas, at(hand.tip))
    fireEvent.pointerMove(canvas, aim)
    tick(8)
    assert.ok(game.movements[1]!.target!.point.distanceTo(weak.point) < 0.0001)
    fireEvent.pointerUp(canvas, aim)
    const lip = game.movements[1]!.target!
    assert.ok(lip.purchase >= 0.44)
    assert.equal(lip.purchase >= 0.81, green, `${wall.face}: ${lip.purchase}`)
    const end = at(lip.point)
    const pixels = Math.hypot(end.clientX - aim.clientX, end.clientY - aim.clientY)
    if (green) assert.ok(pixels > distance && pixels <= distance + 3)
    else assert.ok(Math.abs(pixels - distance) < 0.01, `${wall.face}: corrected ${pixels} px`)
    assert.ok(lip.point.distanceTo(weak.point) <= 0.02)
    tick(110)
    assert.ok(hand.contact && hand.tip.equals(lip.point))
    assert.equal(game.moves, 1)
    dom.window.close()
  }
})

test('medium grips and one-bar palms improve near green but stay exact with no upgrade in range', () => {
  for (const [x, y, medium, upgrade] of [
    [0.31, 1.3, true, true],
    [0.49, 1.52, false, true],
    [0.69, 1.12, true, false],
    [0.06, 1.04, false, false],
  ] as const) {
    const { dom, canvas, game, rig, tick, at } = onWall()
    rig.front()
    tick(150)
    const hand = game.pose.limbs[1]
    const target = rock.contact(x, y, false)
    assert.ok(medium ? target.purchase >= 0.44 && target.purchase < 0.81 : target.purchase < 0.16)
    const aim = at(target.point)
    fireEvent.pointerDown(canvas, at(hand.tip))
    fireEvent.pointerMove(canvas, aim)
    fireEvent.pointerUp(canvas, aim)
    const lip = game.movements[1]!.target!
    if (upgrade) {
      assert.ok(lip.purchase >= 0.81)
      assert.ok(rig.project(target.point).distanceTo(rig.project(lip.point)) < 10)
    } else assert.ok(lip.point.distanceTo(target.point) < 0.0001)
    tick(110)
    assert.ok(hand.tip.distanceTo(lip.point) < 0.0001)
    assert.ok(hand.contact && hand.load > 0)
    assert.equal(hand.grip, upgrade ? lip.grip : medium ? target.grip : 'smear')
    assert.equal(game.moves, 1)
    dom.window.close()
  }
})

test('a click above green still catches a precise downward lip or settles farther within range', () => {
  for (const [wall, x, y, dy, drop] of [
    [rock, 0.56, 1.323, 2, 0],
    [rock, 0.56, 1.323, -2, 5],
    [copperRift(), 0.49, 1.33, 0, 4],
    [copperRift(), 0.49, 1.33, -3, 8],
    [rock, 0.36, 1.715, 0, 0],
  ] as const) {
    const { dom, canvas, game, rig, tick, at } = onWall(wall)
    rig.front()
    tick(150)
    const hand = game.pose.limbs[1]
    const start = at(hand.tip)
    const aim = at(wall.contact(x, y, false).point)
    aim.clientY += dy
    fireEvent.pointerDown(canvas, start)
    fireEvent.pointerUp(canvas, start)
    fireEvent.pointerMove(canvas, aim)
    const picked = game.movements[1]!.target!
    assert.ok(dy === 2 ? picked.purchase >= 0.81 : picked.purchase < 0.44)
    fireEvent.pointerDown(canvas, aim)
    fireEvent.pointerUp(canvas, aim)
    const lip = game.movements[1]!.target!
    if (drop) {
      const end = at(lip.point)
      assert.ok(lip.purchase >= 0.81 && lip.point.y < picked.point.y)
      assert.ok(lip.point.distanceTo(picked.point) <= (drop > 5 ? 0.05 : 0.025))
      assert.ok(Math.abs(end.clientX - aim.clientX) <= (drop > 5 ? 3 : 1.01))
      assert.ok(Math.abs(end.clientY - aim.clientY - drop) < (drop > 5 ? 2 : 0.01))
    } else assert.equal(lip, picked)
    tick(110)
    assert.ok(hand.tip.distanceTo(lip.point) < 0.0001)
    dom.window.close()
  }
})

test('a medium lip four pixels below beats a separate green edge above the aim', () => {
  const wall = copperRift()
  const { dom, canvas, game, rig, tick, at } = onWall(wall)
  rig.front()
  tick(150)
  const hand = game.pose.limbs[1]
  const weak = wall.contact(0.6, 1.52, false)
  const start = at(hand.tip)
  const aim = at(weak.point)
  const below = rig.pick(aim.clientX, aim.clientY + 4)!.point
  const yellow = wall.contact(below.x, below.y, false)
  assert.ok(yellow.purchase >= 0.44 && yellow.purchase < 0.81 && game.preview(1, yellow) === 'good')
  const above = rig.pick(aim.clientX, aim.clientY - 7)!.point
  assert.ok(wall.contact(above.x, above.y, false).purchase >= 0.81)
  fireEvent.pointerDown(canvas, start)
  fireEvent.pointerUp(canvas, start)
  fireEvent.pointerMove(canvas, aim)
  const picked = game.movements[1]!.target!
  assert.ok(picked.purchase < 0.44)
  fireEvent.pointerDown(canvas, aim)
  fireEvent.pointerUp(canvas, aim)
  const released = game.movements[1]!.target!
  assert.ok(released.point.distanceTo(yellow.point) < 0.001, `${released.purchase}`)
  tick(110)
  assert.ok(hand.tip.distanceTo(released.point) < 0.0001)
  dom.window.close()
})

test('hand and shoe outlines are requested only while hovering over the local climber with a free pointer', () => {
  const { dom, canvas, input, game, tick, at } = onWall()
  const hover = () => fireEvent.pointerMove(canvas, at(game.pose.chest))
  assert.equal(input.showOutlines, false)
  hover()
  assert.equal(input.showOutlines, true)
  tick(180)
  assert.equal(input.showOutlines, true)
  fireEvent.pointerLeave(canvas)
  assert.equal(input.showOutlines, false)
  fireEvent.pointerMove(canvas, { ...at(game.pose.chest), clientX: 50 })
  assert.equal(input.showOutlines, false)
  hover()
  fireEvent.pointerDown(canvas, at(game.pose.limbs[0].tip))
  hover()
  assert.equal(input.showOutlines, false)
  fireEvent.pointerUp(canvas, at(game.pose.chest))
  input.reset()
  tick(120)
  hover()
  assert.equal(input.showOutlines, true)
  fireEvent.keyDown(dom.window.document, { code: 'KeyH' })
  assert.equal(input.showOutlines, false)
  fireEvent.click(getByRole(dom.window.document.body, 'button', { name: 'Resume' }))
  fireEvent.keyDown(dom.window.document, { code: 'KeyP' })
  hover()
  assert.equal(input.showOutlines, false)
  dom.window.close()
})

test('sliding across the visible underside of a lip keeps the shoe aimed at its exposed rim', () => {
  const wall = splitPillar()
  const { dom, canvas, game, rig, tick, at } = onWall(wall)
  const foot = game.pose.limbs[3]
  const start = at(foot.tip)
  const rim = { ...start, clientX: 828, clientY: 606 }
  const hit = rig.pick(rim.clientX, rim.clientY)!.point
  assert.ok(wall.height(hit.x, hit.y) - hit.z > 0.019)
  fireEvent.pointerDown(canvas, start)
  for (const clientX of [819, 824, 828, 836, 828]) {
    fireEvent.pointerMove(canvas, { ...rim, clientX })
    tick(9)
    const aim = game.movements[3]?.target
    assert.ok(aim, `shoe lost the lip at ${clientX}`)
    const screen = rig.project(aim.point)
    assert.ok(Math.hypot(screen.x - clientX, screen.y - rim.clientY) < 5)
  }
  fireEvent.pointerUp(canvas, rim)
  tick(120)
  assert.ok(foot.contact && game.moves === 1 && !game.falls)
  assert.ok(foot.tip.distanceTo(hit) < 0.03)
  dom.window.close()
})

test('releasing a hand over the underside of a projecting flake plants on the rim instead of dropping into air', () => {
  const wall = splitPillar()
  const { dom, canvas, game, rig, tick, at } = onWall(wall)
  const hand = game.pose.limbs[1]
  const start = at(hand.tip)
  const under = { ...start, clientX: 686, clientY: 396 }
  const hit = rig.pick(under.clientX, under.clientY)!.point
  assert.ok(wall.height(hit.x, hit.y) - hit.z > 0.03)
  fireEvent.pointerDown(canvas, start)
  fireEvent.pointerMove(canvas, under)
  tick(35)
  fireEvent.pointerUp(canvas, under)
  tick(120)
  assert.ok(hand.contact && !hand.hang && game.moves === 1)
  assert.ok(hand.tip.distanceTo(hit) < 0.065)
  assert.equal(hand.tip.z, wall.height(hand.tip.x, hand.tip.y))
  dom.window.close()
})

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

test('successive clicks hand off only after landing, steer by cursor delta and right-click returns the offered limb', () => {
  const wall = copperRift()
  const { dom, canvas, input, game, tick, at } = onWall(wall)
  const limbs = game.pose.limbs
  const click = (point: ReturnType<typeof at>, button = 0) => {
    fireEvent.pointerDown(canvas, { ...point, button })
    fireEvent.pointerUp(canvas, { ...point, button })
  }
  const step = wall.contact(-0.35, 0.46, true).point
  const hold = wall.contact(0.48, 1.93, false).point
  const hand = limbs[1].tip.clone()
  click(at(limbs[2].tip))
  const first = at(step)
  fireEvent.pointerMove(canvas, first)
  tick(6)
  click(first)
  tick(8)
  assert.ok(!limbs[2].contact && limbs[1].contact && input.steering.live === null)
  tick(90)
  assert.ok(limbs[2].contact && limbs[2].tip.distanceTo(step) < 0.001)
  assert.equal(input.steering.live, 1)
  assert.ok(!limbs[1].contact && Math.hypot(limbs[1].tip.x - hand.x, limbs[1].tip.y - hand.y) < 0.001)
  assert.ok(Math.abs(limbs[1].tip.z - hand.z - 0.026) < 0.002)
  const second = {
    ...first,
    clientX: first.clientX + at(hold).clientX - at(hand).clientX,
    clientY: first.clientY + at(hold).clientY - at(hand).clientY,
  }
  fireEvent.pointerMove(canvas, second)
  assert.ok(game.movements[1]!.target!.point.distanceTo(hold) < 0.001)
  tick(30)
  click(second)
  tick(110)
  assert.equal(game.moves, 2)
  assert.ok(limbs[1].contact && limbs[1].tip.distanceTo(hold) < 0.001)
  const next = input.steering.live
  assert.ok(next !== null && next !== 1)
  const origin = game.movements[next]!.old!.point
  const nudge = { ...second, clientY: second.clientY - 28 }
  fireEvent.pointerMove(canvas, nudge)
  tick(40)
  assert.ok(limbs[next].tip.y > origin.y + 0.06)
  click(nudge, 2)
  tick(100)
  assert.ok(limbs[next].contact && limbs[next].tip.equals(origin))
  assert.ok(limbs.every((limb) => limb.contact))
  assert.equal(game.moving, null)
  assert.equal(game.moves, 2)
  assert.equal(game.falls, 0)
  dom.window.close()
})

test('right-click and Left Shift both lift the hand just clicked down and return it on the second tap', () => {
  const wall = copperRift()
  for (const shiftFirst of [false, true]) {
    const { dom, canvas, game, input, tick, at } = onWall(wall)
    const hand = game.pose.limbs[1]
    const original = hand.tip.clone()
    const spot = at(wall.contact(0.335, 1.338, false).point)
    const click = (point: ReturnType<typeof at>, button = 0) => {
      fireEvent.pointerDown(canvas, { ...point, button })
      fireEvent.pointerUp(canvas, { ...point, button })
    }
    const back = (shift: boolean) => {
      if (!shift) return click(spot, 2)
      fireEvent.keyDown(document, { code: 'ShiftLeft' })
      fireEvent.keyDown(document, { code: 'ShiftLeft', repeat: true })
      fireEvent.keyUp(document, { code: 'ShiftLeft' })
    }
    click(at(original))
    fireEvent.pointerMove(canvas, spot)
    click(spot)
    tick(110)
    const planted = hand.tip.clone()
    const offered = input.steering.live
    assert.ok(hand.contact && offered !== null && offered !== 1)
    const next = game.movements[offered]!.old!.point
    fireEvent.pointerMove(canvas, { ...spot, clientX: spot.clientX + 1 })
    back(shiftFirst)
    tick(70)
    assert.equal(input.steering.live, 1)
    assert.ok(game.pose.limbs[offered].contact && game.pose.limbs[offered].tip.equals(next))
    assert.ok(!hand.contact && !hand.load && !game.supports[1].touch)
    assert.ok(hand.tip.distanceTo(planted.setZ(planted.z + 0.026)) < 0.002)
    assert.equal(game.moves, 1)
    back(!shiftFirst)
    tick(105)
    assert.ok(hand.contact && hand.tip.equals(original))
    assert.equal(game.moving, null)
    assert.equal(game.moves + game.falls, 0)
    dom.window.close()
  }
})

test('using Shift as a modifier, losing focus and tapping Right Shift never lift a limb', () => {
  const { dom, canvas, game, tick, at } = onWall()
  const spot = at(game.pose.limbs[1].tip)
  fireEvent.pointerMove(canvas, spot)
  fireEvent.keyDown(document, { code: 'ShiftRight' })
  fireEvent.keyUp(document, { code: 'ShiftRight' })
  assert.equal(game.moving, null)
  fireEvent.keyDown(document, { code: 'ShiftLeft' })
  fireEvent.pointerDown(canvas, { ...spot, shiftKey: true })
  const drag = { ...spot, clientX: spot.clientX + 33, shiftKey: true }
  fireEvent.pointerMove(canvas, drag)
  tick(15)
  assert.ok(game.lean.x > 0.2)
  fireEvent.pointerUp(canvas, drag)
  fireEvent.keyUp(document, { code: 'ShiftLeft' })
  assert.equal(game.moving, null)
  fireEvent.keyDown(document, { code: 'ShiftLeft' })
  fireEvent.keyDown(document, { code: 'KeyC', shiftKey: true })
  fireEvent.keyUp(document, { code: 'KeyC' })
  fireEvent.keyUp(document, { code: 'ShiftLeft' })
  assert.equal(game.moving, null)
  fireEvent.keyDown(document, { code: 'ShiftLeft' })
  fireEvent.blur(window)
  fireEvent.focus(window)
  fireEvent.keyUp(document, { code: 'ShiftLeft' })
  assert.equal(game.moving, null)
  dom.window.close()
})

test('right-click preserves the offered hand and reopens the last shoe, and a drag never starts a chain', () => {
  const wall = copperRift()
  const { dom, canvas, input, game, tick, at } = onWall(wall)
  const hand = game.pose.limbs[1]
  const grip = wall.contact(0.335, 1.338, false).point
  fireEvent.pointerDown(canvas, at(hand.tip))
  fireEvent.pointerMove(canvas, at(grip))
  fireEvent.pointerUp(canvas, at(grip))
  tick(110)
  assert.equal(input.steering.live, null)
  const landed = hand.tip.clone()
  assert.ok(landed.distanceTo(grip) < 0.001)
  const shoe = game.pose.limbs[2]
  const before = shoe.tip.clone()
  const start = at(before)
  const end = at(wall.contact(-0.35, 0.46, true).point)
  fireEvent.pointerDown(canvas, start)
  fireEvent.pointerUp(canvas, start)
  fireEvent.pointerMove(canvas, end)
  fireEvent.pointerDown(canvas, end)
  fireEvent.pointerUp(canvas, end)
  tick(110)
  assert.equal(input.steering.live, 1)
  const placed = shoe.tip.clone()
  fireEvent.pointerDown(canvas, { ...end, button: 2 })
  fireEvent.pointerUp(canvas, { ...end, button: 2 })
  tick(90)
  assert.ok(hand.contact && hand.tip.equals(landed))
  assert.equal(game.moves, 2)
  assert.equal(input.steering.live, 2)
  assert.ok(!shoe.contact && shoe.tip.distanceTo(placed.setZ(placed.z + 0.026)) < 0.002)
  fireEvent.pointerDown(canvas, { ...end, button: 2 })
  fireEvent.pointerUp(canvas, { ...end, button: 2 })
  tick(105)
  assert.ok(shoe.contact && shoe.tip.equals(before) && hand.tip.equals(landed))
  assert.equal(game.moves, 1)
  assert.equal(input.steering.live, null)
  dom.window.close()
})

test('right-click during a landing, regripping in place or choosing another limb stops the mouse handoff', () => {
  const wall = copperRift()
  for (const stop of ['back', 'stay', 'choose'] as const) {
    const { dom, canvas, input, game, tick, at } = onWall(wall)
    const shoe = game.pose.limbs[2]
    const before = shoe.tip.clone()
    const start = at(before)
    const goal = wall.contact(-0.35, 0.46, true).point
    const end = at(goal)
    fireEvent.pointerDown(canvas, start)
    fireEvent.pointerUp(canvas, start)
    fireEvent.pointerMove(canvas, end)
    if (stop === 'stay') fireEvent.pointerMove(canvas, start)
    const click = stop === 'stay' ? start : end
    fireEvent.pointerDown(canvas, click)
    fireEvent.pointerUp(canvas, click)
    tick(5)
    if (stop === 'back') {
      fireEvent.pointerDown(canvas, { ...end, button: 2 })
      fireEvent.pointerUp(canvas, { ...end, button: 2 })
    } else if (stop === 'choose') {
      fireEvent.keyDown(document, { code: 'Space' })
      fireEvent.keyDown(document, { code: 'KeyS' })
      fireEvent.keyUp(document, { code: 'KeyS' })
      fireEvent.keyUp(document, { code: 'Space' })
    }
    tick(110)
    if (stop === 'back') {
      assert.equal(input.steering.live, 2)
      assert.ok(!shoe.contact && shoe.tip.distanceTo(goal.clone().setZ(goal.z + 0.026)) < 0.002)
      fireEvent.keyDown(document, { code: 'ShiftLeft' })
      fireEvent.keyUp(document, { code: 'ShiftLeft' })
      tick(110)
      assert.ok(shoe.tip.equals(before))
    }
    assert.equal(game.moves, stop === 'choose' ? 1 : 0, stop)
    assert.ok(
      game.pose.limbs.every((limb) => limb.contact),
      stop,
    )
    assert.equal(game.moving, null, stop)
    if (stop === 'choose') assert.equal(input.steering.selected, 3)
    dom.window.close()
  }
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
  assert.ok(game.supports[1].patch && !arm.hang && arm.tip.distanceTo(stop) < 0.18)
  assert.equal(game.moving, null)
  assert.equal(game.moves, 1)
  dom.window.close()
})

test('holding W continues up the wall one limb per click and key-up during landing stops the sequence', () => {
  const { dom, canvas, input, game, tick } = onWall(copperRift())
  const click = { pointerId: 1, clientX: 80, clientY: 90, button: 0 }
  fireEvent.keyDown(document, { code: 'KeyW' })
  for (const [i, duration] of [
    [2, 82],
    [1, 68],
    [3, 65],
  ] as const) {
    const limb = game.pose.limbs[i]
    const height = limb.tip.y
    const before = game.moves
    tick(duration)
    assert.equal(input.steering.live, i)
    assert.ok(limb.tip.y > height + 0.3)
    assert.ok(game.pose.limbs.every((a) => a === limb || a.contact))
    fireEvent.pointerDown(canvas, click)
    fireEvent.pointerUp(canvas, click)
    if (i === 3) fireEvent.keyUp(document, { code: 'KeyW' })
    for (let j = 0; j < 100 && game.moving !== null; j++) {
      assert.equal(input.steering.live, null)
      tick()
    }
    assert.ok(limb.contact && game.moves === before + 1)
  }
  tick(80)
  assert.equal(game.moving, null)
  assert.equal(game.falls, 0)
  dom.window.close()
})

test('a Space tap plants one limb at a time while W stays down, without flashing the selection prompt', () => {
  const { dom, input, game, tick } = onWall(copperRift())
  fireEvent.keyDown(document, { code: 'KeyW' })
  for (const [i, height] of [
    [2, 0.46],
    [1, 1.91],
  ] as const) {
    for (let t = 0; t < 100 && (game.movements[i]?.target?.point.y ?? -1) < height; t++) tick()
    const target = game.movements[i]!.target!
    assert.ok(Math.abs(target.point.y - height) < 0.01)
    fireEvent.keyDown(document, { code: 'Space' })
    tick(8)
    fireEvent.keyDown(document, { code: 'Space', repeat: true })
    input.draw()
    assert.ok(document.getElementById('selection')!.hidden)
    assert.equal(game.movements[i]!.target, target)
    fireEvent.keyUp(document, { code: 'Space' })
    assert.equal(input.steering.live, null)
    for (let j = 0; j < 60 && game.moving !== null; j++) tick()
    assert.ok(game.pose.limbs[i].contact && game.pose.limbs[i].tip.equals(target.point))
  }
  tick(20)
  assert.equal(input.steering.live, 3)
  assert.equal(game.moves, 2)
  dom.window.close()
})

test('Space confirms a pointer aim but choosing a limb with Space plus a key or wheel never places it', () => {
  for (const action of ['place', 'key', 'wheel', 'blur']) {
    const { dom, input, canvas, game, tick, at } = onWall()
    const start = at(game.pose.limbs[1].tip)
    fireEvent.pointerDown(canvas, start)
    fireEvent.pointerUp(canvas, start)
    fireEvent.pointerMove(canvas, at(rock.contact(0.335, 1.338, false).point))
    tick(12)
    assert.equal(input.steering.live, 1)
    const target = game.movements[1]!.target!.point
    fireEvent.keyDown(document, { code: 'Space' })
    if (action === 'key') {
      fireEvent.keyDown(document, { code: 'KeyD' })
      fireEvent.keyUp(document, { code: 'KeyD' })
    } else if (action === 'wheel') fireEvent.wheel(canvas, { deltaY: 80 })
    else if (action === 'blur') dom.window.dispatchEvent(new dom.window.Event('blur'))
    fireEvent.keyUp(document, { code: 'Space' })
    tick(100)
    assert.equal(game.moves, action === 'place' ? 1 : 0, action)
    if (action === 'place') assert.ok(game.pose.limbs[1].tip.equals(target))
    if (action === 'key') assert.equal(input.steering.live, 1)
    if (action === 'wheel') assert.equal(input.steering.selected, 2)
    dom.window.close()
  }
})

test('a held direction leaves the previous grade readable while the next limb starts moving', () => {
  const { dom, canvas, input, game, tick } = onWall(copperRift())
  fireEvent.keyDown(document, { code: 'KeyW' })
  tick(82)
  const click = { pointerId: 1, clientX: 80, clientY: 90, button: 0 }
  fireEvent.pointerDown(canvas, click)
  fireEvent.pointerUp(canvas, click)
  for (let i = 0; i < 30 && game.moving !== null; i++) tick()
  assert.equal(game.moves, 1)
  input.placed(2, 'good')
  tick(22)
  input.draw()
  assert.equal(input.steering.live, 1)
  assert.ok(queryByRole(document.body, 'img', { name: 'good hold' }))
  tick(44)
  input.draw()
  assert.ok(queryByRole(document.body, 'img', { name: 'good hold' }))
  tick(44)
  input.draw()
  assert.equal(queryByRole(document.body, 'img', { name: 'good hold' }), null)
  dom.window.close()
})

test('pressing a direction just after a placement leaves its grade fully visible until it fades on time', () => {
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft']) {
    const { dom, input, game, tick } = onWall(copperRift())
    fireEvent.keyDown(document, { code: 'KeyW' })
    tick(82)
    fireEvent.keyUp(document, { code: 'KeyW' })
    fireEvent.keyDown(document, { code: 'Space' })
    fireEvent.keyUp(document, { code: 'Space' })
    for (let i = 0; i < 100 && game.moving !== null; i++) tick()
    assert.equal(game.moves, 1)
    input.placed(2, 'good')
    tick(12)
    fireEvent.keyDown(document, { code })
    tick(24)
    input.draw()
    assert.equal(input.steering.live !== null, code.startsWith('Key'), code)
    const mark = queryByRole(document.body, 'img', { name: 'good hold' })
    assert.ok(mark, `${code} cleared the grade`)
    assert.equal(mark.style.opacity, '1', code)
    tick(74)
    input.draw()
    assert.equal(queryByRole(document.body, 'img', { name: 'good hold' }), null, code)
    dom.window.close()
  }
})

test('a quick Space tap or click prefers the lip just crossed; after waiting or moving on only nearby rock counts', () => {
  const wall = copperRift()
  for (const [height, pause, space, grade] of [
    [1.624, 0, false, 'good'],
    [1.735, 0, true, 'medium'],
    [1.954, 0, true, 'good'],
    [1.624, 35, false, 'nearby good'],
    [1.78, 0, false, 'nearby medium'],
    [2.04, 0, false, 'none'],
    [2.04, 35, false, 'none'],
  ] as const) {
    const { dom, canvas, input, game, rig, tick } = onWall(wall)
    const click = { pointerId: 1, clientX: 80, clientY: 90, button: 0 }
    const place = () => {
      fireEvent.pointerDown(canvas, click)
      fireEvent.pointerUp(canvas, click)
    }
    fireEvent.keyDown(document, { code: 'KeyW' })
    for (let t = 0; t < 100 && (game.movements[2]?.target?.point.y ?? -1) < 0.46; t++) tick()
    place()
    for (let t = 0; t < 60 && game.moving !== null; t++) tick()
    for (let t = 0; t < 100 && (game.movements[1]?.target?.point.y ?? -1) < height; t++) tick()
    assert.equal(input.steering.live, 1)
    if (pause) {
      fireEvent.keyUp(document, { code: 'KeyW' })
      input.steering.point(wall.contact(game.movements[1]!.target!.point.x, height, false))
    }
    const aimed = game.movements[1]!.target!
    assert.ok(Math.abs(aimed.point.y - height) < 0.01)
    assert.ok(aimed.purchase < 0.44)
    tick(pause)
    if (space) {
      fireEvent.keyDown(document, { code: 'Space' })
      tick(10)
      fireEvent.keyUp(document, { code: 'Space' })
    } else place()
    const target = game.movements[1]!.target!
    if (grade === 'none') assert.equal(target, aimed)
    else if (grade === 'nearby good' || grade === 'nearby medium') {
      assert.ok(target.purchase >= 0.44)
      assert.equal(target.purchase >= 0.81, grade === 'nearby good')
      assert.ok(Math.abs(target.point.x - aimed.point.x) > 0.01)
      assert.ok(rig.project(target.point).distanceTo(rig.project(aimed.point)) <= 30)
    } else {
      assert.ok(target.purchase >= (grade === 'good' ? 0.81 : 0.44), `at ${height}: ${target.purchase}`)
      assert.ok(target.point.y < aimed.point.y && target.point.distanceTo(aimed.point) <= 0.055)
      assert.equal(target.point.x, aimed.point.x)
    }
    tick(50)
    assert.ok(game.pose.limbs[1].tip.distanceTo(target.point) < 0.001)
    assert.equal(game.moves, 2)
    assert.equal(game.falls, 0)
    dom.window.close()
  }
})

test('a drag catches a crossed edge until a gap, then only upgrades nearby misses and leaves precise landings alone', () => {
  const wall = copperRift()
  for (const [y, correction] of [
    [1.624, 'crossed'],
    [1.666, 'nearby'],
    [1.576, 'exact'],
    [1, 'exact'],
  ] as const) {
    const { dom, canvas, game, rig, tick, at } = onWall(wall)
    const hand = game.pose.limbs[1]
    const edge = wall.contact(0.56, 1.585, false)
    const drop = at(wall.contact(0.56, y, false).point)
    fireEvent.pointerDown(canvas, at(hand.tip))
    fireEvent.pointerMove(canvas, at(edge.point))
    tick(24)
    fireEvent.pointerMove(canvas, drop)
    tick(3)
    const before = game.movements[1]!.target!
    assert.ok(Math.abs(before.point.y - y) < 0.001)
    fireEvent.pointerUp(canvas, drop)
    const released = game.movements[1]!.target!
    if (correction === 'crossed') assert.ok(released.point.distanceTo(edge.point) < 0.001)
    else if (correction === 'nearby') {
      assert.ok(released.purchase >= 0.44 && released.purchase < 0.81)
      assert.ok(released.point.distanceTo(edge.point) > 0.055)
      assert.ok(rig.project(before.point).distanceTo(rig.project(released.point)) < 10)
    } else assert.equal(released, before)
    tick(85)
    assert.ok(hand.tip.distanceTo(released.point) < 0.001, `released at ${y}`)
    dom.window.close()
  }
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
    assert.notEqual(game.moving, i)
    assert.equal(game.moves, 1)
    assert.ok(game.supports[i].patch && game.pose.limbs[i].tip.distanceTo(stop) < 0.18, `limb ${i}`)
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

test('hold feedback outlasts another limb’s reach but clears when its own limb lifts, on lost contact, camera change or pause', () => {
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
  assert.ok(draw())
  place()
  input.steering.select(0)
  input.steering.point(rock.contact(-0.21, 1.72, false))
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
