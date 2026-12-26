import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Belay } from '../../rope'
import { CameraRig } from '../camera'
import { Climb, starts, Steering, step } from '../../climbing'
import { needleGate, rock, station, stationFor } from '../../../../tests/granite'

function setViewport(width: number, height: number) {
  Object.defineProperty(globalThis, 'innerWidth', { value: width, configurable: true, writable: true })
  Object.defineProperty(globalThis, 'innerHeight', { value: height, configurable: true, writable: true })
}

function setup() {
  setViewport(1280, 800)
  const game = new Climb(rock, new Belay(rock.height, station))
  for (let i = 0; i < 90; i++) game.tick(step)
  const rig = new CameraRig(rock, game.pose)
  rig.update(game.pose, 0)
  return { game, rig }
}

function stepRig(game: Climb, rig: CameraRig, frames = 1) {
  for (let i = 0; i < frames; i++) rig.update(game.pose, step)
}

test('pick reaches projected planted contacts', () => {
  const { game, rig } = setup()
  let checked = 0
  for (const limb of game.pose.limbs) {
    const point = limb.tip.clone()
    const projected = rig.project(point, new Vector3())
    if (Math.abs(projected.z) >= 1) continue
    const hit = rig.pick(projected.x, projected.y)
    assert.ok(hit, 'projected planted contact should be pickable')
    if (!hit) continue
    assert.ok(Math.abs(hit.point.x - point.x) < 0.12)
    assert.ok(Math.abs(hit.point.y - point.y) < 0.12)
    checked++
  }
  assert.ok(checked >= 2)
})

test('the default and recentered views see every starting grip inside the chimney', () => {
  setViewport(1280, 800)
  const wall = needleGate()
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  const rig = new CameraRig(wall, game.pose)
  for (const start of starts) {
    game.reset(false, start)
    for (let i = 0; i < 160; i++) game.tick()
    rig.reset(game.pose)
    for (const view of ['start', 'recenter']) {
      if (view === 'recenter') {
        rig.turn(-0.9, 0.1)
        stepRig(game, rig, 50)
        rig.front()
        stepRig(game, rig, 100)
      }
      for (const limb of game.pose.limbs) {
        const point = rig.project(limb.tip, new Vector3())
        const hit = rig.pick(point.x, point.y)
        assert.ok(hit && hit.point.distanceTo(limb.tip) < 0.025, `${start} ${view} ${limb.tip.toArray()}`)
      }
    }
  }
})

test('automatic framing keeps climber visible on wide and narrow viewports', () => {
  const { game, rig } = setup()
  for (const [width, height] of [
    [1280, 800],
    [720, 1280],
    [1600, 700],
  ]) {
    setViewport(width, height)
    rig.resize()
    rig.reset(game.pose)
    stepRig(game, rig, 5)
    const pelvis = rig.project(game.pose.pelvis.clone(), new Vector3())
    assert.ok(pelvis.y > height * 0.58 && pelvis.y < height * 0.79)
    const head = rig.project(game.pose.head.clone(), new Vector3())
    assert.ok(head.y > 10 && head.y < pelvis.y - 18)
    for (const limb of game.pose.limbs) {
      const tip = rig.project(limb.tip.clone(), new Vector3())
      assert.ok(tip.x >= -3 && tip.x <= width + 3)
      assert.ok(tip.y >= -3 && tip.y <= height + 3)
      assert.ok(Math.abs(tip.z) < 1)
    }
  }
})

test('follow and straight-on views leave room above the hands and below the feet for the next move', () => {
  const { game, rig } = setup()
  const checkFraming = () => {
    const heights = game.pose.limbs.map(({ tip }) => rig.project(tip).y / innerHeight)
    const top = Math.min(...heights)
    const bottom = Math.max(...heights)
    assert.ok(top > 0.27 && bottom < 0.85, `contacts span ${top} to ${bottom}`)
    assert.ok(bottom - top > 0.49 && bottom - top < 0.55)
  }
  checkFraming()
  rig.front()
  stepRig(game, rig, 150)
  checkFraming()
})

test('survey, lock and reset behavior stay stable', () => {
  const { game, rig } = setup()
  const normalPosition = rig.camera.position.clone()
  rig.scoping = true
  rig.update(game.pose, step)
  const scoped = rig.camera.position.clone()
  assert.ok(scoped.distanceTo(normalPosition) > 0.01)
  rig.update(game.pose, step)
  assert.ok(rig.camera.position.distanceTo(scoped) > 0.005)
  stepRig(game, rig, 8)
  const scopedPosition = rig.camera.position.clone()
  assert.ok(scopedPosition.distanceTo(normalPosition) > 0.05)
  rig.scoping = false
  stepRig(game, rig, 25)
  assert.ok(rig.camera.position.distanceTo(normalPosition) < scopedPosition.distanceTo(normalPosition))

  rig.reset(game.pose)
  rig.update(game.pose, 0)
  const fixed = rig.camera.position.clone()
  rig.locked = true
  game.pose.pelvis.y += 0.5
  game.pose.head.y += 0.5
  for (const limb of game.pose.limbs) {
    limb.tip.y += 0.5
    limb.end.y += 0.5
  }
  stepRig(game, rig, 3)
  assert.ok(rig.camera.position.distanceTo(fixed) < 0.0001)

  rig.reset(game.pose)
  rig.update(game.pose, 0)
  assert.equal(rig.scoping, false)
  assert.equal(rig.locked, false)
  assert.equal(rig.firstPerson, false)
  const projected = rig.project(game.pose.pelvis.clone(), new Vector3())
  assert.ok(Number.isFinite(projected.x) && Number.isFinite(projected.y))
  assert.ok(rig.pick(projected.x, projected.y))
})

test('a sustained survey holds both finishing pitons and the lowest foot, then returns without drifting', () => {
  const { game, rig } = setup()
  const start = rig.camera.position.clone()
  rig.scoping = true
  stepRig(game, rig, 240)
  for (const point of [...game.rope.pitons, game.pose.limbs[2].tip]) {
    const pixel = rig.project(point)
    assert.ok(pixel.x > 15 && pixel.x < innerWidth - 15)
    assert.ok(pixel.y > 15 && pixel.y < innerHeight - 15)
  }
  const middle = rig.camera.position.clone()
  stepRig(game, rig, 240)
  assert.ok(middle.distanceTo(rig.camera.position) < 0.005)
  rig.scoping = false
  stepRig(game, rig, 240)
  assert.ok(rig.camera.position.distanceTo(start) < 0.005)
})

test('nearby partner gets framed without aggressive zoom-out', () => {
  const { game, rig } = setup()
  const startDistance = rig.camera.position.distanceTo(game.pose.pelvis)
  rig.partner = game.pose.pelvis.clone().add(new Vector3(0.9, 0.18, 0))
  stepRig(game, rig, 45)
  const partner = rig.partner.clone()
  const pelvis = rig.project(game.pose.pelvis.clone(), new Vector3())
  const mate = rig.project(partner, new Vector3())
  assert.ok(Math.abs(pelvis.z) < 1 && Math.abs(mate.z) < 1)
  assert.ok(pelvis.x >= 0 && pelvis.x <= innerWidth)
  assert.ok(mate.x >= 0 && mate.x <= innerWidth)
  const closeDistance = rig.camera.position.distanceTo(game.pose.pelvis)
  assert.ok(closeDistance > startDistance * 1.02 && closeDistance < startDistance * 1.45)

  rig.partner = game.pose.pelvis.clone().add(new Vector3(7, 0, 0))
  const before = rig.camera.position.clone()
  stepRig(game, rig, 2)
  const after = rig.camera.position.clone()
  assert.ok(after.distanceTo(before) < 0.55)
})

test('a partner shifting weight to move one foot does not disturb my view', () => {
  const { game, rig } = setup()
  rig.partner = game.pose.pelvis.clone().add(new Vector3(-1.14, 0.18, 0))
  stepRig(game, rig, 360)
  const before = rig.project(game.pose.limbs[1].tip)
  rig.partner.add(new Vector3(0.18, -0.06, 0.02))
  stepRig(game, rig, 100)
  assert.ok(before.distanceTo(rig.project(game.pose.limbs[1].tip)) < 2)
})

test('a lower partner leaves headroom for the next reach', () => {
  const { game, rig } = setup()
  const hip = game.pose.pelvis
  rig.partner = hip.clone().add(new Vector3(1.1, -1.4, 0))
  stepRig(game, rig, 320)
  const high = hip.clone().add(new Vector3(0.48, 1.12, -0.31))
  assert.ok(rig.project(high).y > innerHeight * 0.08)
  assert.ok(rig.project(game.pose.limbs[2].tip).y < innerHeight * 0.96)
})

test('steering one foot and reversing does not pull the view down, and a fall never snaps the lens', () => {
  const { game, rig } = setup()
  const hand = game.pose.limbs[0].tip.clone(),
    start = rig.project(hand)
  const steer = new Steering(game)
  steer.select(2)
  let peak = 0
  for (let i = 0; i < 170; i++) {
    const y = i < 26 ? 1 : i < 52 ? -1 : 0
    steer.drive(0, y, step)
    if (y) rig.follow(game.pose.limbs[2].tip, step)
    game.tick()
    rig.update(game.pose, step)
    peak = Math.max(peak, rig.project(hand).distanceTo(start))
  }
  assert.ok(peak < 12, `planted hand moved ${peak}px`)
  game.letGo()
  let maxTurn = 0
  for (let i = 0; i < 200; i++) {
    const q = rig.camera.quaternion.clone()
    game.tick()
    rig.update(game.pose, step)
    maxTurn = Math.max(maxTurn, q.angleTo(rig.camera.quaternion))
    assert.ok(rig.project(game.pose.pelvis).y < innerHeight)
  }
  assert.ok(maxTurn < 0.005, `one-tick turn ${maxTurn}`)
})

test('eye view filters breathing without allowing a wall collision', () => {
  const { game, rig } = setup()
  rig.pov(game.pose)
  rig.update(game.pose, step)
  const eye = rig.camera.position.clone()
  for (let i = 0; i < 480; i++) {
    game.tick()
    rig.update(game.pose, step)
    const p = rig.camera.position
    assert.ok(p.distanceTo(eye) < 0.003)
    assert.ok(p.z > rock.height(p.x, p.y) + 0.08)
  }
})

test('focus eases off the trees only with rock in front of the eye or free camera, without zooming', () => {
  const { game, rig } = setup()
  assert.equal(rig.wallFocus, 1)
  for (const free of [true, false]) {
    rig.reset(game.pose)
    if (free) rig.toggleFree()
    else rig.pov(game.pose)
    stepRig(game, rig, 90)
    const field = rig.camera.fov
    assert.ok(rig.wallFocus > 0.98)
    rig.turn(Math.PI, 0.12)
    stepRig(game, rig, 10)
    assert.ok(rig.wallFocus > 0.35 && rig.wallFocus < 0.95)
    stepRig(game, rig, 120)
    assert.ok(rig.wallFocus < 0.01)
    assert.equal(rig.camera.fov, field)
    rig.turn(-Math.PI, -0.12)
    stepRig(game, rig, 120)
    assert.ok(rig.wallFocus > 0.98)
    assert.equal(rig.camera.fov, field)
  }
})

test('detaching from eye view clears the helmet and returns to the same look direction', () => {
  const { game, rig } = setup()
  const p = game.pose
  rig.pov(p)
  rig.turn(-0.18, 0.08)
  stepRig(game, rig, 3)
  const before = rig.camera.quaternion.clone()
  rig.toggleFree()
  stepRig(game, rig)
  assert.ok(rig.camera.position.distanceTo(p.head) > 1)
  assert.ok(rig.camera.fov < 60)
  assert.ok(rig.project(p.head).y > 0 && rig.project(p.head).y < innerHeight)
  for (let i = 0; i < 140; i++) {
    rig.fly(0, 0, 1, step, true)
    stepRig(game, rig)
    assert.ok(rig.camera.position.distanceTo(p.head) > 0.16)
    assert.ok(rig.camera.position.distanceTo(p.chest) > 0.17)
  }
  rig.toggleFree()
  stepRig(game, rig)
  assert.ok(rig.firstPerson && rig.camera.fov > 70)
  assert.ok(before.angleTo(rig.camera.quaternion) < 0.001)
})

test('the wider follow view can be turned, held and recentered; free camera can face the valley', () => {
  const { game, rig } = setup()
  const p = game.pose,
    camera = rig.camera
  const home = camera.position.clone()
  assert.ok(home.distanceTo(p.pelvis) > 3.6 && home.distanceTo(p.pelvis) < 3.78)
  rig.turn(1, 0.15)
  stepRig(game, rig, 100)
  assert.ok(camera.position.x < p.pelvis.x - 0.5)
  const turned = camera.position.clone()
  stepRig(game, rig, 100)
  assert.ok(turned.distanceTo(camera.position) < 0.002)
  rig.toggleFree()
  assert.ok(rig.free)
  rig.turn(Math.PI, 0)
  for (let i = 0; i < 120; i++) {
    rig.fly(0.2, 0.5, 1, step, false)
    rig.update(p, step)
  }
  assert.ok(camera.getWorldDirection(new Vector3()).z > 0.7)
  assert.ok(camera.position.distanceTo(turned) > 0.8)
  rig.toggleFree()
  rig.update(p, step)
  assert.ok(camera.position.distanceTo(turned) < 0.005)
  rig.front()
  stepRig(game, rig, 150)
  assert.ok(camera.position.distanceTo(home) < 0.002)
  rig.toggleFree()
  for (let i = 0; i < 360; i++) {
    rig.fly(0, 0, 1, step, true)
    rig.update(p, step)
    const eye = camera.position
    assert.ok(eye.z > rock.height(eye.x, eye.y) + 0.12)
  }
  rig.reset(p)
  assert.equal(rig.free, false)
})
