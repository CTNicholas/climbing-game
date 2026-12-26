import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lower, upper } from '../anatomy'
import { Climb, step, type Feedback } from '../climb'
import { Belay } from '../../rope'
import { Steering } from '../steering'
import { rock, splitPillar, stationFor } from '../../../../tests/granite'

function start(feedback?: Feedback, wall = rock) {
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)), feedback)
  const input = new Steering(game)
  function run(ticks: number, x = 0, y = 0) {
    for (let n = 0; n < ticks; n++) {
      input.drive(x, y, step)
      game.tick()
    }
  }
  run(100)
  return { game, input, run, limbs: game.pose.limbs }
}

test('a fast cursor leads each limb, which gathers speed and settles at the latest aim', () => {
  for (const [i, x, y] of [
    [0, -0.222, 1.525],
    [1, 0.14, 1.61],
    [2, -0.4, 0.47],
    [3, 0.405, 0.67],
  ] as const) {
    const { game, input, run, limbs } = start()
    const tip = limbs[i].tip
    const from = tip.clone()
    const previous = tip.clone()
    input.select(i)
    input.point(rock.contact(x, y, i >= 2))
    let peak = 0
    let stride = 0
    for (let tick = 1; tick <= 60; tick++) {
      run(1)
      stride = Math.max(stride, game.swing[i].length())
      const speed = Math.hypot(tip.x - previous.x, tip.y - previous.y) / step
      peak = Math.max(peak, speed)
      if (tick === 5) assert.ok(speed < 1.5, `limb ${i} launched at ${speed} m/s`)
      if (tick === 12) {
        const travel = tip.distanceTo(from)
        assert.ok(travel > 0.055 && travel < 0.18, `limb ${i} travelled ${travel} m in 100 ms`)
      }
      previous.copy(tip)
    }
    const cap = i < 2 ? 2.38 : 2.2
    assert.ok(stride > cap - 0.1 && stride <= cap + 0.001, `limb ${i} reached ${stride} m/s`)
    assert.ok(peak < 2.4, `limb ${i} peaked at ${peak} m/s`)
    assert.ok(Math.hypot(tip.x - x, tip.y - y) < 0.01)
    assert.equal(input.live, i)
    assert.equal(game.moves, 0)
    input.point(rock.contact(from.x, from.y, i >= 2))
    run(10)
    assert.ok(tip.distanceTo(from) > 0.18)
    run(60)
    assert.ok(Math.hypot(tip.x - from.x, tip.y - from.y) < 0.01)
  }
})

test('held directions gain speed on long reaches without speeding up the first nudge', () => {
  const { game, input, run } = start()
  for (const i of [1, 2] as const) {
    input.select(i)
    const y = game.pose.limbs[i].tip.y
    const aim = () => game.movements[i]!.target!.point.y
    run(2, 0, 1)
    assert.ok(Math.abs(aim() - y - 2 * 0.34 * step) < 0.00001)
    run(28, 0, 1)
    const before = aim()
    run(4, 0, 1)
    assert.ok(Math.abs((aim() - before) / (4 * step) - 1.13) < 0.001)
    input.cancel()
    run(100)
  }
})

test('a limb still moving after 400 ms eases up to a higher speed, by key or pointer', () => {
  for (const pointing of [false, true]) {
    const { game, input, run, limbs } = start()
    const { tip } = limbs[1]
    const y = tip.y
    input.select(1)
    input.point(rock.contact(tip.x + 0.4, y, false))
    run(120)
    let early = 0,
      late = 0,
      last = 0
    for (let k = 0; k < 100; k++) {
      if (pointing) input.point(rock.contact(tip.x - 0.3, y, false))
      run(1, pointing ? 0 : -1, 0)
      const speed = game.swing[1].length()
      if (k < 48) early = Math.max(early, speed)
      else {
        late = Math.max(late, speed)
        assert.ok(speed - last < 0.12, `sped up by ${speed - last} m/s in one tick`)
      }
      last = speed
    }
    assert.ok(early < (pointing ? 2.45 : 1.25), `already ${early} m/s within 400 ms`)
    assert.ok(late > early + 0.03 && late < (pointing ? 2.61 : 1.35), `${late} m/s after ${early} m/s`)
  }
})

test('steering moves the actual limb before gripping, pauses, reverses and returns to the low step', () => {
  const { game, input, run, limbs } = start()
  assert.equal(input.selected, 2)
  const positions = limbs.map((c) => c.tip.clone())
  run(30, 0, 1)
  assert.equal(input.live, 2)
  assert.equal(game.moves, 0)
  assert.equal(limbs[2].contact, false)
  assert.ok(limbs[2].tip.y > positions[2].y + 0.12)
  run(14)
  const at = limbs[2].tip.clone()
  run(18)
  assert.ok(limbs[2].tip.distanceTo(at) < 0.001)
  run(19, 0, -1)
  assert.ok(limbs[2].tip.y < at.y - 0.04)
  input.cancel()
  run(110)
  assert.equal(game.moving, null)
  assert.equal(game.moves, 0)
  for (const [i, limb] of limbs.entries()) {
    assert.ok(limb.contact && limb.tip.distanceTo(positions[i]) < 0.0001)
  }
})

test('selection and a distant click cannot launch a limb; grip and undo resolve through contact', () => {
  const { game, input, run, limbs } = start()
  const from = limbs[2].tip.clone(),
    to = rock.contact(-0.4, 0.47, true)
  input.select(2)
  run(30)
  assert.equal(input.grip(), false)
  assert.ok(limbs[2].contact && limbs[2].tip.equals(from))
  input.point(to)
  assert.equal(input.grip(), false)
  run(46)
  const hovering = limbs[2].tip.clone()
  assert.ok(hovering.distanceTo(to.point) < 0.04 && hovering.z > to.point.z)
  assert.ok(!limbs[2].contact && game.moves === 0)
  assert.ok(input.grip())
  run(80)
  assert.equal(game.moves, 1)
  assert.ok(limbs[2].contact && limbs[2].tip.equals(to.point))
  assert.notEqual(input.selected, 2)
  input.cancel(true)
  run(110)
  assert.equal(game.moves, 0)
  assert.ok(limbs[2].contact && limbs[2].tip.equals(from))
})

test('adjusting a landed grip replaces a single move and never replays a grade on cancel, regrip or undo', () => {
  const grades: string[] = []
  const { game, input, run, limbs } = start((_name, _point, _strength, _i, grade) => {
    if (grade) grades.push(grade)
  })
  const hand = limbs[1]
  const original = hand.tip.clone()
  const good = rock.contact(0.335, 1.338, false)
  const poor = rock.contact(0.56, 1.323, false)
  input.select(1)
  input.point(good)
  input.release(true)
  run(95)
  for (const regrip of [false, true]) {
    assert.ok(input.reopen(null)?.equals(good.point))
    run(35)
    if (regrip) assert.ok(input.release(true))
    else input.cancel()
    run(90)
    assert.ok(hand.contact && hand.tip.equals(good.point))
    assert.equal(game.moves, 1)
    assert.deepEqual(grades, ['good'])
  }
  assert.ok(input.reopen(null))
  input.point(poor)
  input.release(true)
  run(100)
  assert.ok(hand.contact && hand.tip.equals(poor.point))
  assert.equal(game.moves, 1)
  assert.ok(input.reopen(null))
  input.cancel(true)
  run(100)
  assert.ok(hand.contact && hand.tip.equals(original))
  assert.equal(game.moves, 0)
  assert.deepEqual(grades, ['good', 'poor'])
})

test('a release considers only reachable upgrades, excluding the original contact, and undo returns there', () => {
  for (const [i, x, y, u, v] of [
    [1, 0.31, 1.3, 0.335, 1.338],
    [2, -0.646, -0.023, -0.4, 0.47],
  ] as const) {
    const grades: string[] = []
    const { game, run, limbs } = start((_name, _point, _strength, _i, grade) => {
      if (grade) grades.push(grade)
    })
    const foot = i >= 2
    const original = game.supports[i].touch!
    const aim = rock.contact(x, y, foot)
    const upgrade = rock.contact(u, v, foot)
    const beyond = { ...upgrade, point: upgrade.point.clone().setY(4) }
    const nearOld = { ...original, point: original.point.clone().setX(original.point.x + 0.01) }
    const input = new Steering(game, (target, shoe, better) => {
      assert.equal(target, aim)
      assert.equal(shoe, foot)
      return [beyond, nearOld, aim, upgrade].find(better)
    })
    input.select(i)
    input.point(aim)
    assert.ok(input.release(true))
    assert.equal(game.movements[i]!.target, upgrade)
    run(110)
    assert.ok(limbs[i].contact && limbs[i].tip.equals(upgrade.point))
    input.cancel(true)
    run(120)
    assert.ok(limbs[i].contact && limbs[i].tip.equals(original.point))
    assert.deepEqual(grades, ['good'])
    assert.equal(game.moves, 0)
  }
})

test('regripping a one-bar hold in place never searches, even when the pointer repicks the rock', () => {
  for (const [i, x, y] of [
    [0, 0.198, 1.66],
    [3, 0.35, 0.4],
  ] as const) {
    const { game, input, run, limbs } = start()
    input.select(i)
    input.point(rock.contact(x, y, i >= 2))
    assert.ok(input.release(true))
    run(100)
    const placed = limbs[i].tip.clone()
    const adjusting = new Steering(game, () => assert.fail('unexpected grip search'))
    for (const repick of [false, true]) {
      assert.ok(adjusting.reopen(i))
      if (repick) adjusting.point(rock.contact(x, y, i >= 2))
      assert.ok(adjusting.release(true))
      run(100)
      assert.ok(limbs[i].contact && limbs[i].tip.equals(placed))
      assert.equal(game.moves, 1)
    }
  }
})

test('a just-released hand can hover before landing and a quick second cancel restores the old grip', () => {
  for (const wait of [0, 55]) {
    const { game, input, run, limbs } = start()
    const original = limbs[0].tip.clone()
    const aim = rock.contact(-0.222, 1.525, false)
    input.select(0)
    input.point(aim)
    run(7)
    input.release(true)
    assert.ok(!limbs[0].contact && input.live === null)
    assert.ok(input.reopen(null)?.equals(aim.point))
    run(wait)
    assert.equal(input.live, 0)
    if (wait) assert.ok(!limbs[0].contact && limbs[0].tip.distanceTo(aim.point) < 0.04)
    input.cancel(true)
    run(115)
    assert.ok(limbs[0].contact && limbs[0].tip.equals(original))
    assert.equal(game.moves + game.falls, 0)
  }
})

test('only landing on a new weight-bearing hold reports its quality, even after an early release', () => {
  for (const [i, x, y, quality] of [
    [1, 0.56, 1.323, 'poor'],
    [0, -0.222, 1.525, 'medium'],
    [1, 0.335, 1.338, 'good'],
    [3, 0.086, 0.073, 'poor'],
    [2, -0.646, -0.023, 'medium'],
    [2, -0.4, 0.47, 'good'],
    [0, 0.198, 1.66, 'poor'],
    [3, 0.35, 0.4, 'poor'],
  ] as const) {
    const landings: string[] = []
    const { game, input, run } = start((_name, _point, _strength, limb, grade) => {
      if (grade) landings.push(`${limb}:${grade}`)
    })
    input.select(i)
    input.point(rock.contact(x, y, i >= 2))
    run(10)
    assert.ok(input.grip(true))
    assert.ok(!game.pose.limbs[i].contact)
    assert.deepEqual(landings, [])
    run(90)
    assert.ok(game.supports[i].touch)
    const expected = [`${i}:${quality}`]
    assert.deepEqual(landings, expected)
    input.cancel(true)
    run(120)
    assert.deepEqual(landings, expected)
  }
})

test('a hand or shoe plants on blank stone for several breaths as a one-bar friction hold', () => {
  for (const [i, x, y] of [
    [0, 0.198, 1.66],
    [3, 0.35, 0.4],
  ] as const) {
    const { game, input, run, limbs } = start()
    const patch = rock.contact(x, y, i >= 2)
    const original = game.supports[i].patch!
    const c = limbs[i]
    input.select(i)
    input.point(patch)
    run(70)
    assert.equal(game.preview(i, patch), 'poor')
    assert.ok(input.grip())
    run(120)
    assert.equal(c.grip, 'smear')
    assert.ok(c.load > 0)
    assert.equal(game.moves, 1)
    for (let n = 0; n < 720; n++) {
      run(1)
      assert.ok(c.tip.distanceTo(patch.point) < 0.001, `limb ${i} moved off blank rock`)
      assert.equal(c.hang, 0)
      assert.ok(c.contact && game.supports[i].patch)
    }
    assert.equal(game.status, 'climbing')
    assert.equal(game.moving, null)
    assert.equal(game.moves, 1)
    assert.ok(c.normal.equals(patch.normal))
    input.select(i)
    input.point(original)
    run(70)
    assert.ok(input.grip())
    run(100)
    assert.ok(c.contact && c.tip.equals(original.point) && c.load > 0)
    assert.equal(game.moves, 2)
  }
})

test('a reach at the arm limit settles an open palm on the nearest reachable stone instead of dropping it', () => {
  const pillar = splitPillar()
  for (const [wall, i, x, y, wait] of [
    [rock, 1, 0.82, 1.439, 5],
    [rock, 1, 0.916, 1.04, 50],
    [pillar, 0, -0.242, 1.705, 5],
    [pillar, 1, 0.724, 1.04, 50],
    [pillar, 0, -0.338, 1.572, 5],
    [pillar, 1, 0.916, 1.439, 5],
    [pillar, 1, 0.916, 1.306, 50],
  ] as const) {
    const { game, input, run, limbs } = start(undefined, wall)
    const target = wall.contact(x, y, false)
    const arm = limbs[i]
    const from = arm.tip.clone()
    const where = `${wall.face} hand ${i} at ${x}, ${y}`
    input.select(i)
    input.point(target)
    run(wait)
    assert.ok(input.grip(true), where)
    for (let n = 0; n < 110 && game.moving !== null; n++) {
      const before = arm.tip.clone()
      run(1)
      assert.ok(!arm.hang && before.distanceTo(arm.tip) < 0.04, `jumped on ${where}`)
    }
    assert.equal(game.moving, null)
    const brace = game.supports[i].touch
    assert.ok(brace, `dropped ${where}`)
    assert.ok(brace.point.distanceTo(target.point) < 0.17, `too far from ${where}`)
    for (let n = 0; n < 130; n++) {
      run(1)
      assert.ok(arm.contact && !arm.hang && game.supports[i].patch, where)
      assert.ok(arm.tip.distanceTo(brace.point) < 0.006, `left ${where} after ${n} ticks`)
      assert.ok(Math.abs(arm.root.distanceTo(arm.bend) - upper[i]) < 1e-6)
      assert.ok(Math.abs(arm.end.distanceTo(arm.bend) - lower[i]) < 1e-6)
    }
    assert.equal(game.moves, 1)
    input.cancel(true)
    run(120)
    assert.ok(arm.contact && arm.tip.equals(from) && !game.falls, `undo missed ${where}`)
    assert.equal(game.moves, 0)
  }
})

test('two sound footholds give time to finish a reach with the other palm pressing on blank rock', () => {
  const { game, input, run, limbs } = start()
  const blank = rock.contact(0.198, 1.66, false)
  const ledge = game.supports[0].patch!
  input.select(0)
  input.point(blank)
  run(60)
  assert.ok(input.grip())
  run(80)
  input.select(1)
  input.point(ledge)
  run(240)
  assert.ok(limbs[0].tip.equals(blank.point) && limbs[0].contact && limbs[0].load > 0)
  assert.ok(limbs[2].load + limbs[3].load > 500)
  assert.equal(game.pose.panic, 0)
  assert.ok(input.grip())
  run(120)
  assert.ok(limbs[1].contact && limbs[1].tip.equals(ledge.point))
  assert.equal(game.moves, 2)
  assert.equal(game.falls, 0)
  input.select(1)
  input.point(ledge)
  run(600)
  assert.ok(!game.falls && game.pose.panic > 0.85, 'the warning follows the braced reach')
  run(30)
  assert.equal(game.falls, 1, 'a palm can push against the wall but cannot pull the climber back in')
})

test('a flick past reach before the first tick finds a one-bar contact near the limb, never a distant free grip', () => {
  for (const i of [1, 3] as const) {
    const { game, input, run, limbs } = start()
    const from = limbs[i].tip.clone()
    const beyond = rock.contact(1.41, 2.12, i >= 2)
    assert.equal(game.preview(i, beyond), 'out')
    input.select(i)
    input.point(beyond)
    assert.ok(input.release(true))
    assert.equal(input.live, null)
    run(135)
    const touch = game.supports[i].touch
    assert.ok(touch && touch.point.distanceTo(from) > 0.15, `limb ${i} never reached the wall`)
    assert.ok(touch.point.distanceTo(beyond.point) > 0.2)
    run(100)
    assert.ok(limbs[i].tip.distanceTo(touch.point) < 0.006 && limbs[i].contact)
    assert.equal(limbs[i].grip, 'smear')
    assert.equal(game.moving, null)
    assert.equal(game.moves, 1)
    assert.equal(game.falls, 0)
  }
})

test('a one-bar palm survives cancel and undo but cannot take a rope rest or arrest a deliberate fall', () => {
  const { game, input, run, limbs } = start()
  const original = game.supports[0].patch!
  const blank = rock.contact(0.198, 1.66, false)
  const touch = () => {
    input.select(0)
    input.point(blank)
    run(65)
    assert.ok(input.grip())
    run(95)
    assert.ok(limbs[0].tip.equals(blank.point) && limbs[0].contact && limbs[0].grip === 'smear')
  }
  touch()
  assert.equal(game.sit(limbs[1].tip.clone()), false)
  input.select(0)
  input.point(original)
  run(28)
  input.cancel()
  run(120)
  assert.ok(limbs[0].tip.equals(blank.point) && limbs[0].contact && limbs[0].grip === 'smear')
  input.cancel(true)
  run(120)
  assert.ok(limbs[0].tip.equals(original.point) && limbs[0].contact)
  assert.equal(game.moves, 0)
  touch()
  game.letGo()
  run(210)
  assert.equal(game.status, 'caught')
  assert.ok(limbs[0].tip.distanceTo(blank.point) > 0.3)
  assert.ok(game.supports.every((s) => !s.touch))
  game.reset()
  run(90)
  assert.ok(limbs.every((c) => c.contact))
})

test('shake-out unloads the tired hand, recovers and replaces it without scoring', () => {
  const { game, limbs, run } = start()
  const old = limbs[1].tip.clone()
  limbs[1].fatigue = 0.5
  game.shakeOut()
  run(70)
  assert.ok(!limbs[1].contact && limbs[1].load === 0 && limbs[1].fatigue < 0.45)
  assert.equal(limbs[0].contact, true)
  run(150)
  assert.ok(limbs[1].contact && limbs[1].tip.equals(old))
  assert.equal(game.moves, 0)
  assert.equal(game.falls, 0)
})

test('a manual hand can be steered and interrupted without lifting a second limb', () => {
  const { game, input, run, limbs } = start()
  const from = limbs[0].tip.clone()
  input.select(0)
  run(24, -1, 0)
  assert.ok(limbs[0].tip.x < from.x - 0.065)
  assert.equal(input.live, 0)
  input.select(3)
  run(4, 0, 1)
  assert.equal(limbs[3].contact, true)
  input.reset()
  game.reset()
  run(120)
  assert.ok(limbs.every((l) => l.contact))
  assert.equal(input.manual, null)
  assert.equal(game.moving, null)
  assert.equal(game.moves, 0)
})

test('a raised left hip gives the outboard shoe room above the jam but still limits the step', () => {
  const { game, input, run, limbs } = start()
  const anchors = limbs.map((c) => c.tip.clone()),
    leg = limbs[2]
  input.select(2)
  input.point(rock.contact(-0.33, 1.12, true))
  run(145)

  assert.ok(leg.tip.y > 0.98 && leg.tip.y < 1.02)
  assert.ok(leg.root.y > game.pose.pelvis.y + 0.014)
  const slope = (leg.root.y - limbs[3].root.y) / (leg.root.x - limbs[3].root.x)
  assert.ok(leg.end.y < leg.root.y + slope * (leg.end.x - leg.root.x))
  assert.ok(leg.bend.y > leg.end.y + 0.15)
  assert.equal(input.grip(), false)
  const jam = rock.contact(-0.33, 0.92, true)
  input.point(jam)
  run(65)
  assert.equal(game.preview(2, jam), 'good')
  assert.ok(input.grip())
  run(160)
  assert.ok(leg.contact && leg.tip.equals(jam.point))
  for (const i of [0, 1, 3]) assert.ok(limbs[i].contact && limbs[i].tip.equals(anchors[i]))
})

test('with both hands left, a right foothold too high in close becomes reachable farther out', () => {
  const { game, input, run, limbs } = start()
  for (const [hand, x, y] of [
    [0, -0.53, 1.41],
    [1, -0.4, 1.395],
  ] as const) {
    input.select(hand)
    input.point(rock.contact(x, y, false))
    run(90)
    assert.ok(input.grip())
    run(120)
  }
  const anchors = limbs.slice(0, 3).map((limb) => limb.tip.clone())
  const leg = limbs[3]
  input.select(3)
  const near = rock.contact(0.06, 0.87, true)
  input.point(near)
  run(135)
  const low = leg.tip.y
  assert.equal(game.preview(3, near), 'out')
  assert.equal(input.grip(), false)
  input.point(rock.contact(0.31, 0.87, true))
  run(90)
  const middle = leg.tip.y
  assert.ok(middle > low + 0.035)
  const wide = rock.contact(0.56, 0.87, true)
  input.point(wide)
  run(120)
  assert.ok(leg.tip.y > middle + 0.02 && Math.abs(leg.tip.y - wide.point.y) < 0.003)
  assert.ok(!leg.contact && leg.root.y > limbs[2].root.y)
  assert.equal(game.preview(3, wide), 'good')
  assert.ok(input.grip())
  run(180)
  assert.ok(leg.contact && leg.tip.equals(wide.point))
  assert.ok(leg.bend.y > leg.end.y + 0.1)
  assert.ok(Math.abs(leg.root.distanceTo(leg.bend) - upper[3]) < 1e-6)
  assert.ok(Math.abs(leg.bend.distanceTo(leg.end) - lower[3]) < 1e-6)
  assert.ok(anchors.every((point, i) => limbs[i].contact && point.equals(limbs[i].tip)))
  assert.equal(game.moves, 3)
  assert.equal(game.falls, 0)
})

test('an impossibly high step stops at the hip, stays steerable, then takes a lower foothold', () => {
  const { game, input, run, limbs } = start()
  input.select(0)
  input.point(rock.contact(-0.222, 1.525, false))
  run(75)
  assert.ok(input.grip())
  run(120)
  const high = rock.contact(-0.19, 1.13, true),
    leg = limbs[2]
  input.select(2)
  input.point(high)
  run(90)
  assert.equal(game.preview(2, high), 'out')
  assert.ok(leg.end.y < leg.root.y && leg.bend.y > leg.end.y + 0.1)
  assert.ok(leg.bend.distanceTo(limbs[0].bend) > 0.125)
  assert.equal(input.grip(), false)
  assert.equal(input.live, 2)
  input.point(rock.contact(-0.26, 0.62, true))
  run(80)
  assert.ok(input.grip())
  run(120)
  assert.ok(leg.contact && leg.tip.y === 0.62)
  assert.equal(game.moves, 2)
})
