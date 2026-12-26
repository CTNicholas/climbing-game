import assert from 'node:assert/strict'
import test from 'node:test'
import { Line3, Vector3 } from 'three'
import { copperRift, stationFor } from '../../../../tests/granite'
import { Climb, type Start } from '../../climbing'
import { Belay } from '../../rope'
import { Hardware } from '../hardware'
import { Protection } from '../protection'
import { Rack } from '../rack'

const wall = copperRift()

function pitch(start: Start = 'lower-right') {
  const belay = new Belay(wall.height, stationFor(wall))
  const grades: string[] = []
  const game = new Climb(wall, belay, (_name, _point, _strength, _i, grade) => {
    if (grade) grades.push(grade)
  })
  game.reset(false, start)
  const gear = new Protection(game, belay)
  const run = (ticks = 120) => {
    for (let i = 0; i < ticks; i++) game.tick()
  }
  run()
  const { limbs } = game.pose
  const holds = limbs.map((limb) => limb.tip.clone())
  const draw = (hand: 0 | 1) => {
    assert.ok(gear.act('place', hand).ok)
    run()
    const piece = game.drawing
    assert.ok(piece)
    assert.equal(limbs[hand].cam, piece.slot)
    return piece
  }
  return { game, gear, run, draw, grades, limbs, holds }
}

test('a cam travels to the planted fingers before its carrier takes the load on Copper Rift', () => {
  const { game, gear, draw, limbs, holds, grades } = pitch()
  const [left, right] = limbs
  const piece = draw(1)
  const from = right.tip.clone()
  assert.ok(game.passCam(0))
  assert.ok(piece.passing && right.tip.equals(from))
  assert.equal(limbs[piece.hand], right)
  assert.ok(!gear.act('place').ok)
  assert.ok(!game.passCam(0))
  let met = false
  for (let t = 0; t < 120 && piece.passing; t++) {
    const before = right.tip.clone()
    game.tick()
    assert.equal(game.drawing, piece)
    assert.equal(game.moving, piece.hand)
    assert.equal(limbs[piece.hand].cam, piece.slot)
    assert.ok(!limbs[piece.hand].contact)
    const planted = limbs[1 - piece.hand]
    assert.ok(planted.contact && planted.cam === null && planted.tip.equals(holds[0]))
    assert.equal(gear.sites.length, 0)
    if (t === 10) {
      assert.ok(right.tip.distanceTo(holds[0]) < from.distanceTo(holds[0]))
      assert.ok(right.tip.distanceTo(holds[0]) > 0.09)
    }
    if (!met && piece.hand === 0) {
      assert.ok(before.distanceTo(left.tip) < 0.045)
      assert.ok(right.load > 0 && left.load === 0)
      met = true
    }
  }
  assert.ok(met && !piece.passing)
  assert.equal(piece.hand, 0)
  assert.ok(left.tip.distanceTo(right.tip) > 0.08)
  assert.equal(game.falls + game.moves, 0)
  assert.deepEqual(grades, [])
})

test('passing needs the other hold within reach, a supporting hand and a planted shoe', () => {
  const { game, draw, gear, limbs } = pitch()
  assert.ok(!game.passCam(1))
  const piece = draw(0)
  const aim = game.movements[0]!.target
  assert.ok(!game.passCam(0) && !game.passCam(1))
  assert.ok(!piece.passing && game.drawing === piece)
  assert.equal(game.movements[0]!.target, aim)
  assert.equal(limbs[0].cam, piece.slot)
  assert.ok(gear.act('place').ok)
  assert.equal(gear.sites[0].slot, piece.slot)

  const close = pitch('lower-left')
  const cam = close.draw(0)
  const [, braced, left, right] = close.limbs
  left.contact = right.contact = false
  assert.ok(!close.game.passCam(1))
  left.contact = true
  braced.contact = false
  assert.ok(!close.game.passCam(1))
  braced.contact = true
  assert.ok(!cam.passing && close.game.passCam(1))
})

test('if the supporting grip starts to slip, the carrier keeps the cam and the other hand stays put', () => {
  const { game, gear, draw, run, limbs, holds } = pitch()
  const piece = draw(1)
  assert.ok(game.passCam(0))
  run(19)
  limbs[0].fatigue = 1
  run(45)
  assert.ok(game.drawing === piece && !piece.passing && piece.hand === 1)
  assert.ok(limbs[0].contact && limbs[0].tip.equals(holds[0]))
  assert.equal(limbs[1].cam, piece.slot)
  assert.equal(gear.sites.length + game.falls, 0)
})

test('cancelling in transit returns the piece to the rack and leaves both original holds', () => {
  const { game, gear, draw, run, limbs, holds } = pitch()
  const piece = draw(1)
  assert.ok(game.passCam(0))
  run(19)
  assert.equal(gear.openCracks().length, 0)
  game.cancelInput()
  assert.ok(!game.drawing && !piece.passing && limbs.every((hand) => hand.cam === null))
  run()
  assert.equal(gear.sites.length, 0)
  assert.ok(limbs.every((limb, i) => limb.contact && limb.tip.equals(holds[i])))
  assert.equal(draw(1).slot, piece.slot)
  assert.equal(game.moves + game.falls, 0)
})

test('both hands can trade the closer holds and a cam without a new move or grade', () => {
  for (const from of [0, 1] as const) {
    const { game, gear, draw, run, limbs, holds, grades } = pitch('lower-left')
    const to = from === 0 ? 1 : 0
    const piece = draw(from)
    assert.ok(game.passCam(to))
    run()
    assert.ok(!piece.passing && piece.hand === to)
    assert.equal(limbs[to].cam, piece.slot)
    if (from === 0) {
      game.aim(to, wall.contact(-0.99, 1.75, false))
      run(60)
      assert.ok(gear.act('place').ok)
      assert.equal(gear.sites[0].slot, piece.slot)
    } else game.cancelInput()
    assert.ok(!game.drawing && limbs.every((hand) => hand.cam === null))
    run(240)
    assert.ok(limbs.every((limb) => limb.contact))
    assert.ok(limbs[0].tip.equals(holds[1]) && limbs[1].tip.equals(holds[0]))
    const forearm = new Line3(limbs[0].bend, limbs[0].end)
    const closest = new Vector3()
    for (let k = 0; k <= 12; k++) {
      const at = new Vector3().lerpVectors(limbs[1].bend, limbs[1].end, k / 12)
      const gap = forearm.closestPointToPoint(at, true, closest).distanceTo(at)
      assert.ok(gap > 0.06, `crossed sleeves only ${gap} m apart after handoff`)
    }
    assert.equal(game.moves + game.falls, 0)
    assert.deepEqual(grades, [])
  }
})

test('an unreachable return finds room beside the planted hand instead of crossing arms', () => {
  const { game, draw, run, limbs, holds, grades } = pitch()
  const [left, right] = limbs
  draw(1)
  assert.ok(game.passCam(0))
  run()
  game.cancelInput()
  run(360)
  assert.ok(right.tip.equals(holds[0]))
  assert.ok(left.tip.x < right.tip.x - 0.09 && left.tip.distanceTo(right.tip) < 0.28)
  assert.ok(limbs.every((limb) => limb.contact))
  assert.equal(game.moves + game.falls, 0)
  assert.deepEqual(grades, [])
})

test('a wide stance rechecks return reach when the hands meet, including a quick cancel', () => {
  const { game, draw, run, limbs, holds } = pitch('middle-right')
  const piece = draw(0)
  assert.ok(game.passCam(1))
  for (let t = 0; t < 120 && piece.hand === 0; t++) game.tick()
  assert.ok(piece.passing && limbs[1].cam === piece.slot)
  game.cancelInput()
  run(240)
  assert.equal(game.moves + game.falls, 0)
  assert.ok(limbs.every((limb) => limb.contact && limb.cam === null))
  assert.ok(limbs[0].tip.equals(holds[1]) && limbs[1].tip.x > limbs[0].tip.x)
})

test('passing back before cancelling restores the starting grips and the same rack slot', () => {
  const { game, draw, run, limbs, holds } = pitch()
  const piece = draw(1)
  for (const to of [0, 1] as const) {
    assert.ok(game.passCam(to))
    run()
    assert.ok(game.drawing === piece && piece.hand === to && !piece.passing)
  }
  game.cancelInput()
  run()
  assert.ok(limbs.every((limb, i) => limb.contact && limb.tip.equals(holds[i])))
  assert.equal(draw(1).slot, piece.slot)
})

test('one visible cam passes between wrists without the carabiner popping across the hands', () => {
  const { draw, game, limbs, gear } = pitch()
  const piece = draw(1)
  const hardware = new Hardware()
  const rack = new Rack()
  const hook = rack.group.getObjectByName(`Draw ${piece.slot + 1}`)!
  const head = hardware.group.children[piece.slot]
  const clip = () => head.children[3].getWorldPosition(new Vector3())
  const render = () => {
    rack.update(game.pose, game.time, 1 / 120)
    hardware.update(gear.sites, 1 / 120, game.pose)
  }
  render()
  assert.ok(game.passCam(0))
  for (let i = 0; i < 90; i++) {
    const before = head.position.clone()
    const biner = clip()
    game.tick()
    render()
    assert.ok(head.visible && !hook.visible)
    assert.equal(hardware.group.children.filter((part) => part.visible).length, 1)
    assert.ok(head.position.distanceTo(before) < 0.03)
    assert.ok(clip().distanceTo(biner) < 0.035)
  }
  assert.ok(clip().x < limbs[0].tip.x)
  game.cancelInput()
  render()
  assert.ok(hook.visible && !head.visible)
})

test('the hand presses a turning cam into its site before releasing it for a quick clip', () => {
  const { draw, game, limbs, gear, run, holds } = pitch()
  const piece = draw(1)
  const hand = limbs[1]
  const hardware = new Hardware()
  const head = hardware.group.children[piece.slot]
  const clip = () => head.children[3].getWorldPosition(new Vector3())
  const render = () => hardware.update(gear.sites, 1 / 120, game.pose)
  render()
  const fingers = hand.tip.clone()
  const carried = head.position.clone()
  const hanging = clip()
  assert.ok(gear.act('place').ok)
  const site = gear.sites[0]
  assert.ok(site.horizontal && !site.clipped && hand.cam === null && !game.drawing)
  const point = site.point.clone()
  const anchor = site.clip.clone()
  for (let tick = 1; tick <= 42; tick++) {
    game.tick()
    render()
    assert.ok(head.visible && !site.clipped && hand.cam === null)
    assert.ok(point.equals(site.point) && anchor.equals(site.clip))
    if (tick === 1) {
      assert.ok(carried.distanceTo(head.position) < 0.005)
      assert.ok(hanging.distanceTo(clip()) < 0.005)
      assert.ok(fingers.distanceTo(hand.tip) < 0.004)
    }
    if (tick === 14) {
      assert.ok(carried.distanceTo(head.position) > 0.01 && head.position.distanceTo(point) > 0.012)
      assert.ok(head.children[0].rotation.z > 0 && head.children[0].rotation.z < Math.PI / 2)
      assert.ok(hand.tip.z < fingers.z && hand.tip.y < point.y - 0.02)
    }
    if (tick === 32) {
      assert.ok(head.position.equals(point) && clip().distanceTo(anchor) < 1e-6)
      assert.ok(hand.tip.z < fingers.z - 0.02 && hand.tip.y < point.y - 0.02)
    }
  }
  assert.ok(gear.act('place').ok && site.clipped)
  run()
  assert.ok(hand.contact && hand.tip.equals(holds[1]))
})
