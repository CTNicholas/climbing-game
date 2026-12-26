import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { allPitches, copperRift, hardPitches, rock, stationFor } from '../../../../tests/granite'
import { Climb } from '../../climbing'
import { Belay } from '../../rope'
import { findCrack } from '../fit'
import { Protection } from '../protection'

function pitch(guest = false, wall = rock) {
  const belay = new Belay(wall.height, stationFor(wall))
  const game = new Climb(wall, belay)
  game.reset(guest)
  const gear = new Protection(game, belay)
  const advance = (seconds = 1) => {
    for (let i = 0; i < seconds * 120; i++) game.tick()
  }
  const place = () => {
    const drawn = gear.act('place')
    if (!drawn.ok) return drawn
    advance()
    return gear.act('place')
  }
  advance()
  return { game, belay, gear, advance, place }
}

function lowerCams(wall: typeof rock) {
  for (const guest of [false, true]) {
    const { gear, game, advance, place } = pitch(guest, wall)
    assert.ok(place().ok)
    const { point, horizontal } = gear.sites[0]
    const dx = horizontal ? 0 : 0.04
    const dy = horizontal ? 0.04 : 0
    assert.ok(wall.height(point.x, point.y) < point.z)
    for (const sign of [-1, 1]) {
      assert.ok(wall.height(point.x + sign * dx, point.y + sign * dy) > point.z)
    }
    advance()
    assert.ok(gear.act('place').ok && gear.sites[0].clipped)
    advance()
    assert.ok(gear.act('rest').ok)
    advance()
    assert.equal(game.status, 'resting')
    assert.equal(game.falls, 0)
  }
}

test('each climber can set a cam in solid rock and sit on the rope at the base of Copper Rift', () => {
  lowerCams(copperRift())
})

test('the new pitches have working cam and rest positions on both lines', () => {
  for (const load of hardPitches) lowerCams(load())
})

test('the short pocket left of the Copper Rift start takes a cam between the two broken slabs', () => {
  const wall = copperRift()
  const { game } = pitch(false, wall)
  const target = new Vector3(-0.267, 1.354, 0)
  const fit = findCrack(wall.height, game.pose, [], 0, target)
  assert.ok(fit && !fit.horizontal)
  const { x, y, z } = fit.point
  assert.ok(Math.hypot(x - target.x, y - target.y) < 0.035)
  assert.ok(wall.height(x, y) < z)
  for (const side of [-1, 1]) assert.ok(wall.height(x + side * 0.04, y) > z)
})

test('a cam reveals only usable lengths of crack once it leaves the belt, on every face', () => {
  for (const load of allPitches) {
    const wall = load()
    const { game, gear, advance } = pitch(false, wall)
    const near = (p: Vector3) => Math.hypot(p.x - 0.39, p.y - 1.35) < 0.05
    assert.equal(gear.openCracks().length, 0)
    assert.ok(gear.act('place', 1).ok)
    for (let frame = 0; frame < 24; frame++) {
      advance(1 / 60)
      assert.equal(gear.openCracks().length, 0)
    }
    advance(0.6)
    const slots = gear.openCracks()
    assert.ok(slots.filter(near).length > 3, `${wall.face}: missing the horizontal slot`)
    assert.ok(slots.every((p) => findCrack(wall.height, game.pose, [], 1, p)))
    assert.strictEqual(gear.openCracks(), slots, 'a steady hand reuses the light mask')
    const occupied = slots.find(near)!
    gear.occupied = [occupied]
    assert.ok(gear.openCracks().every((p) => Math.hypot(p.x - occupied.x, p.y - occupied.y) >= 0.145))
    gear.occupied = []
    assert.ok(gear.openCracks().some(near))
    game.aim(1, wall.contact(occupied.x, occupied.y, false))
    advance(0.35)
    assert.ok(gear.act('place').ok)
    assert.equal(gear.openCracks().length, 0)
  }
})

test('a drawn left cam reveals the vertical slot and clears on lost support, cancellation or a drop', () => {
  const { game, gear, advance } = pitch()
  assert.ok(gear.act('place', 0).ok)
  advance()
  assert.ok(gear.openCracks().some((p) => Math.hypot(p.x + 0.25, p.y - 1.4) < 0.07))
  game.pose.limbs[1].contact = false
  assert.equal(gear.openCracks().length, 0)
  game.pose.limbs[1].contact = true
  game.cancelInput()
  assert.equal(gear.openCracks().length, 0)
  advance()
  assert.ok(gear.act('place').ok)
  advance()
  assert.ok(gear.openCracks().length > 0)
  game.letGo()
  assert.equal(gear.openCracks().length, 0)
})

test('draw from the belt, aim freely, then fit only at the chosen crack or cancel without losing a cam', () => {
  const { game, gear, advance } = pitch()
  const hand = game.pose.limbs[1]
  const hold = hand.tip.clone()
  assert.ok(gear.act('place', 1).ok)
  assert.equal(hand.cam, null)
  assert.equal(gear.sites.length, 0)
  assert.ok(!gear.act('place').ok, 'cannot place straight from the rack')
  advance(0.48)
  assert.equal(hand.cam, 0)
  assert.ok(hand.tip.distanceTo(game.pose.pelvis) < 0.3 && hand.tip.z > game.pose.pelvis.z)
  advance(0.65)
  assert.ok(hand.tip.y > hand.root.y && !hand.contact)
  assert.equal(gear.sites.length, 0)
  game.aim(1, rock.contact(0.19, 1.55, false))
  advance(0.3)
  assert.ok(!gear.act('place').ok)
  assert.equal(hand.cam, 0)
  assert.ok(!gear.act('clean').ok && !gear.act('rest').ok)
  game.cancelInput()
  advance()
  assert.equal(hand.cam, null)
  assert.ok(hand.contact && hand.tip.equals(hold))
  assert.ok(gear.act('place', 1).ok)
  game.aim(1, rock.contact(0.39, 1.35, false))
  advance()
  assert.ok(gear.act('place').ok)
  assert.equal(hand.cam, null)
  assert.equal(gear.sites[0].slot, 0)
  assert.ok(gear.sites[0].point.distanceTo(new Vector3(0.39, 1.35, -0.05)) < 0.06)
  assert.ok(!gear.sites[0].clipped)
  advance()
  assert.ok(hand.contact && hand.tip.equals(hold))
  assert.equal(game.moves + game.falls, 0)
})

test('a hand carrying a cam catches up to a fast change of aim before it can set the piece', () => {
  const { game, gear, advance } = pitch()
  const hand = game.pose.limbs[1]
  assert.ok(gear.act('place', 1).ok)
  advance(1.2)
  const from = hand.tip.clone()
  game.aim(1, rock.contact(0.1, 1.6, false))
  advance(0.1)
  const distance = from.distanceTo(hand.tip)
  assert.ok(distance > 0.08 && distance < 0.22, `a carried cam travelled ${distance} m in 100 ms`)
  advance(0.3)
  assert.ok(Math.hypot(hand.tip.x - 0.1, hand.tip.y - 1.565) < 0.015)
  game.aim(1, rock.contact(0.39, 1.35, false))
  advance(0.1)
  assert.ok(!gear.act('place').ok)
  advance(0.3)
  assert.ok(gear.act('place').ok)
})

test('a dropped climber never leaves an unplaced cam suspended in the air', () => {
  const { game, gear, advance } = pitch()
  assert.ok(gear.act('place').ok)
  advance()
  assert.ok(game.pose.limbs.some((c) => c.cam !== null))
  game.letGo()
  advance()
  assert.ok(game.pose.limbs.every((c) => c.cam === null))
  assert.equal(gear.sites.length, 0)
})

test('a cam needs opposing walls within real reach, not a painted hold or a single step', () => {
  const { game } = pitch()
  const pose = game.pose
  const target = new Vector3(-0.25, 1.4, 0)
  for (const surface of [() => 0, (x: number) => (x > -0.25 ? 0.08 : 0)]) {
    assert.equal(findCrack(surface, pose, [], 0, target), null)
  }
  const fit = findCrack(rock.height, pose, [], 0, target)!
  assert.ok(fit && fit.point.distanceTo(pose.limbs[0].root) < 0.67)
  const { x, y, z } = fit.point
  assert.ok(rock.height(x, y) < z && z < Math.min(rock.height(x - 0.04, y), rock.height(x + 0.04, y)))
  assert.ok(fit.clip.y < y && fit.clip.z > rock.height(fit.clip.x, fit.clip.y) + 0.055)
  assert.equal(findCrack(rock.height, pose, [fit.point], 0, target), null)
  assert.equal(findCrack(rock.height, pose, [], 0, new Vector3(-0.26, 3, 0)), null)
})

test('a shallow horizontal break behind a flake can take a rotated cam; a bare shelf cannot', () => {
  const { game } = pitch()
  const aim = new Vector3(0.44, 1.34, 0)
  const slot = (_x: number, y: number) => (Math.abs(y - 1.34) < 0.018 ? -0.035 : 0)
  const shelf = (_x: number, y: number) => (y < 1.34 ? 0.028 : 0)
  assert.equal(findCrack(shelf, game.pose, [], 1, aim), null)
  const fit = findCrack(slot, game.pose, [], 1, aim)
  assert.ok(fit?.horizontal)
  assert.ok(fit.point.z < 0 && fit.point.z > -0.035)
})

for (const guest of [false, true]) {
  test(`one palm stays on stone through a rope rest, arm swaps and standing ${guest ? 'west' : 'main'}`, () => {
    const { game, gear, advance, place, belay } = pitch(guest)
    const hands = game.pose.limbs.slice(0, 2)
    const original = hands.map((hand) => hand.tip.clone())
    assert.ok(place().ok)
    advance()
    assert.ok(gear.act('place').ok)
    advance()
    hands[0].fatigue = 0.8
    assert.ok(gear.act('rest').ok)
    const sides = new Set<number>()
    let last = -1
    let changes = 0
    for (let k = 0; k < 16 * 120; k++) {
      game.tick()
      const braced = hands.findIndex(
        ({ hang, tip }) => hang < 0.01 && Math.abs(tip.z - rock.height(tip.x, tip.y)) < 0.009,
      )
      assert.ok(braced !== -1, `both hands off at ${k / 120}s`)
      assert.ok(hands.every((c) => !c.load && !c.strain && !c.contact))
      if (k < 120) assert.equal(braced, 1, 'tired arm should rest first')
      if (k > 120) assert.ok(belay.tension > 250)
      const loose = hands[1 - braced]
      if (loose.hang > 0.9) {
        if (last !== -1 && last !== braced) changes++
        last = braced
        sides.add(braced)
      }
    }
    assert.equal(sides.size, 2)
    assert.equal(changes, 2)
    assert.ok(hands[0].fatigue < 0.08)
    assert.ok(gear.act('rest').ok)
    advance(1.4)
    assert.equal(game.status, 'climbing')
    assert.ok(hands.every((c, i) => c.contact && c.tip.equals(original[i])))
    assert.equal(game.moves + game.falls, 0)
  })

  test(`place, clip, sit, regain both holds and reuse the piece from the ${guest ? 'west' : 'main'} stance`, () => {
    const { game, belay, gear, advance, place } = pitch(guest)
    const { limbs, pelvis, tie } = game.pose
    const before = limbs.map((a) => a.tip.clone())
    const start = pelvis.clone()
    assert.equal(gear.act('rest').ok, false)
    assert.equal(gear.act('clean').ok, false)
    assert.equal(place().ok, true)
    const cam = gear.sites[0]
    assert.ok(!cam.clipped && cam.clip.y > tie.y + 0.18)
    assert.ok(game.moving !== null && game.moving < 2)
    advance()
    assert.equal(gear.act('rest').ok, false)
    assert.equal(gear.act('place').ok, true)
    assert.equal(gear.sites.length, 1)
    assert.ok(cam.clipped)
    advance()
    assert.ok(belay.line().some((p) => p.equals(cam.clip)))
    limbs[0].fatigue = 0.65
    assert.ok(gear.act('rest').ok)
    game.lift(2)
    game.letGo()
    advance(2)
    assert.equal(game.status, 'resting')
    assert.deepEqual(
      limbs.map((l) => l.contact),
      [false, false, true, true],
    )
    assert.ok(pelvis.y < start.y - 0.04 && pelvis.z > start.z + 0.04)
    assert.ok(limbs[0].fatigue < 0.4 && limbs[0].load === 0 && limbs[1].load === 0)
    assert.ok(belay.tension > 300 && belay.tension < 900, `tension ${belay.tension}`)
    assert.equal(gear.act('clean').ok, false)
    assert.equal(gear.act('place').ok, false)
    assert.ok(gear.act('rest').ok)
    advance(1.5)
    assert.equal(game.status, 'climbing')
    assert.equal(game.moves + game.falls, 0)
    assert.ok(limbs.every((l, i) => l.contact && l.tip.equals(before[i])))
    assert.ok(gear.act('clean').ok)
    assert.equal(gear.sites.length, 0)
    assert.ok(!belay.line().some((p) => p.equals(cam.clip)))
    advance()
    assert.ok(place().ok)
    assert.equal(gear.sites[0].slot, cam.slot)
    gear.reset()
    game.reset(guest)
    advance()
    assert.equal(gear.sites.length, 0)
    assert.ok(pelvis.distanceTo(start) < 0.04)
  })
}

test('steering a hand controls the fit and a partner already occupying the slot blocks it', () => {
  const { game, gear, advance } = pitch()
  game.lift(0)
  game.aim(0, rock.contact(0.19, 1.55, false))
  assert.ok(gear.act('place').ok)
  advance()
  assert.ok(!gear.act('place').ok)
  game.aim(0, rock.contact(-0.245, 1.406, false))
  advance(0.4)
  const occupied = new Vector3(-0.25, 1.4, -0.08)
  gear.occupied = [occupied]
  assert.ok(!gear.act('place').ok)
  gear.occupied = []
  assert.ok(gear.act('place').ok)
  assert.ok(gear.sites[0].point.distanceTo(occupied) < 0.09)
  advance()
  assert.equal(game.moving, null)
  assert.ok(game.pose.limbs[0].contact)
  assert.ok(gear.act('clean').ok)
  assert.equal(gear.sites.length, 0)
})

test('a loaded piece cannot be cleaned and the climber still gets caught on it', () => {
  const { game, gear, advance, place } = pitch()
  assert.ok(place().ok)
  advance()
  assert.ok(gear.act('place').ok)
  advance()
  const start = game.pose.pelvis.y
  game.letGo()
  advance(1.5)
  assert.equal(game.status, 'caught')
  assert.equal(game.needsReset, false)
  assert.ok(start - game.pose.pelvis.y < 0.55)
  assert.equal(gear.act('clean').ok, false)
  assert.equal(gear.sites.length, 1)
  game.lift(1)
  assert.equal(game.moving, 1)
})

test('a cam on the wall cannot protect a fall until the rope runs through it', () => {
  const { game, gear, advance, place } = pitch()
  assert.ok(place().ok)
  advance()
  assert.equal(gear.sites[0].clipped, false)
  game.letGo()
  advance(2)
  assert.ok(game.needsReset)
  assert.equal(gear.act('place').ok, false)
  game.lift(1)
  assert.equal(game.moving, null)
})

test('quick inputs during the clip animation preserve the original handhold on return', () => {
  const { game, gear, advance, place } = pitch()
  const initial = game.pose.limbs.map((l) => l.tip.clone())
  assert.ok(place().ok)
  advance(0.33)
  assert.ok(gear.act('place').ok)
  advance(0.11)
  assert.ok(gear.act('rest').ok)
  advance()
  assert.ok(gear.act('rest').ok)
  advance()
  assert.ok(game.pose.limbs.every((l, i) => l.contact && l.tip.equals(initial[i])))
})

test('there are five placements, and cleaning returns a slot without erasing other guides', () => {
  const { gear, advance, belay, place } = pitch()
  for (let n = 0; n < 5; n++) {
    assert.ok(place().ok, `piece ${n + 1}`)
    advance()
    assert.ok(gear.act('place').ok)
    advance()
  }
  assert.equal(new Set(gear.sites.map((s) => s.slot)).size, 5)
  assert.equal(gear.act('place').ok, false)
  assert.ok(gear.act('clean').ok)
  assert.equal(gear.sites.length, 4)
  assert.ok(gear.sites.every((s) => belay.line().some((p) => p.equals(s.clip))))
})
