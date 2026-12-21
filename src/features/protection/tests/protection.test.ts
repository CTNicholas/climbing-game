import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { rock, station } from '../../../../tests/granite'
import { Climb } from '../../climbing'
import { Belay } from '../../rope'
import { findCrack } from '../fit'
import { Protection } from '../protection'

function pitch(guest = false) {
  const belay = new Belay(rock.height, station)
  const game = new Climb(rock, belay)
  game.reset(guest)
  const gear = new Protection(game, belay)
  const advance = (seconds = 1) => {
    for (let i = 0; i < seconds * 120; i++) game.tick()
  }
  advance()
  return { game, belay, gear, advance }
}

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
  test(`place, clip, sit, regain both holds and reuse the piece from the ${guest ? 'west' : 'main'} stance`, () => {
    const { game, belay, gear, advance } = pitch(guest)
    const { limbs, pelvis, tie } = game.pose
    const before = limbs.map((a) => a.tip.clone())
    const start = pelvis.clone()
    assert.equal(gear.act('rest').ok, false)
    assert.equal(gear.act('clean').ok, false)
    assert.equal(gear.act('place').ok, true)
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
    assert.ok(gear.act('place').ok)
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
  assert.ok(!gear.act('place').ok)
  game.aim(0, rock.contact(-0.245, 1.406, false))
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
  const { game, gear, advance } = pitch()
  for (let i = 0; i < 2; i++) {
    assert.ok(gear.act('place').ok)
    advance()
  }
  const start = game.pose.pelvis.y
  game.letGo()
  advance(1.5)
  assert.equal(game.status, 'caught')
  assert.ok(start - game.pose.pelvis.y < 0.55)
  assert.equal(gear.act('clean').ok, false)
  assert.equal(gear.sites.length, 1)
})

test('quick inputs during the clip animation preserve the original handhold on return', () => {
  const { game, gear, advance } = pitch()
  const initial = game.pose.limbs.map((l) => l.tip.clone())
  assert.ok(gear.act('place').ok)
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
  const { gear, advance, belay } = pitch()
  for (let n = 0; n < 5; n++) {
    assert.ok(gear.act('place').ok, `piece ${n + 1}`)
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
