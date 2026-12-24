import assert from 'node:assert/strict'
import { test } from 'node:test'
import { copperRift, rock, splitPillar, stationFor } from '../../../../tests/granite'
import type { Limb } from '../../../core/rig'
import { Belay } from '../../rope'
import { lower, reach, upper } from '../anatomy'
import { Climb, step } from '../climb'
import type { Start } from '../starts'
import { Steering } from '../steering'

const wall = copperRift()

type Hold = readonly [x: number, y: number]
type Reach = {
  face?: typeof wall
  from?: Start
  hand: 0 | 1
  high: 2 | 3
  aim: Hold
  before: readonly (readonly [Limb, number, number])[]
}

const right: Reach = { hand: 1, high: 2, aim: [0.51, 2.34], before: [[2, -0.19, 0.74]] }
const left: Reach = { hand: 0, high: 3, aim: [0.05, 1.93], before: [] }

function climber({ face = wall, from = 'lower-right', hand, high, aim, before }: Reach) {
  const grades: string[] = []
  const game = new Climb(face, new Belay(face.height, stationFor(face)), (_cue, _at, _power, i, quality) => {
    if (quality) grades.push(`${i}:${quality}`)
  })
  game.reset(false, from)
  const input = new Steering(game)
  const { limbs, pelvis } = game.pose
  const run = (ticks: number, each?: (tick: number) => void) => {
    for (let k = 1; k <= ticks; k++) {
      game.tick()
      each?.(k)
    }
  }
  run(120)
  for (const [i, x, y] of before) {
    input.select(i)
    input.point(face.contact(x, y, i >= 2))
    run(75)
    assert.ok(input.release(true))
    run(105)
  }
  grades.length = 0
  const low = (5 - high) as Limb
  const target = face.contact(...aim, false)
  const holds = limbs.map((limb) => limb.tip.clone())
  assert.ok(limbs.every((limb) => limb.contact))
  assert.ok(holds[high].y > holds[low].y + 0.3)
  return {
    game,
    input,
    run,
    limbs,
    pelvis,
    grades,
    holds,
    target,
    low,
    hand,
    high,
    moves: game.moves,
    leg: (i: Limb) => limbs[i].root.distanceTo(limbs[i].end),
    planted: (i: Limb) => limbs[i].contact && limbs[i].tip.equals(holds[i]),
    start() {
      input.select(hand)
      input.point(target)
    },
    rise() {
      this.start()
      for (let k = 0; k < 260 && limbs[low].contact; k++) game.tick()
      assert.ok(!limbs[low].contact, 'the low shoe should leave its hold')
    },
  }
}

test('a sustained reach loads the high leg, pops the low heel and drives the hips up on either side', () => {
  for (const reaching of [right, left]) {
    const c = climber(reaching)
    const { game, limbs, pelvis, hand, high, low, holds, target } = c
    const where = `hand ${hand}`
    c.start()
    c.run(96)
    assert.ok(c.planted(low), `${where} stepped off before a second of trying`)
    assert.ok(limbs[hand].tip.distanceTo(target.point) > 0.05, `${where} was never out of reach`)
    const hips = pelvis.y
    const bent = c.leg(high)
    const pushing = limbs[high].load
    const resting = limbs[low].load
    let lifted = 0,
      heel = 0,
      unloaded = Infinity,
      fastest = 0
    let previous = pelvis.y
    const joints = limbs.map((limb) => limb.bend.clone())
    c.run(200, (k) => {
      if (limbs[low].contact) {
        heel = Math.max(heel, limbs[low].end.y - limbs[low].tip.y)
        unloaded = limbs[low].load
        assert.ok(c.planted(low))
      } else lifted ||= 96 + k
      assert.ok(c.planted(high) && c.planted((1 - hand) as Limb), `${where} lost a support on tick ${k}`)
      assert.ok(limbs[hand].root.distanceTo(limbs[hand].end) <= reach[hand] + 0.004, `${where} arm stretched`)
      for (const [i, limb] of limbs.entries()) {
        assert.ok(Math.abs(limb.root.distanceTo(limb.bend) - upper[i]) < 1e-6)
        assert.ok(Math.abs(limb.end.distanceTo(limb.bend) - lower[i]) < 1e-6)
        assert.ok(limb.bend.distanceTo(joints[i]) < 0.03, `joint ${i} jumped on ${where}, tick ${k}`)
        joints[i].copy(limb.bend)
      }
      fastest = Math.max(fastest, Math.abs(pelvis.y - previous) / step)
      previous = pelvis.y
    })
    assert.ok(lifted > 110 && lifted < 190, `${where} toe left after ${lifted} ticks`)
    assert.ok(heel > 0.12, `${where} heel only rose to ${heel} m`)
    assert.ok(unloaded < resting * 0.3, `${where} still had ${unloaded} N on the low shoe at lift-off`)
    assert.ok(limbs[high].load > pushing * 1.4, `${where} high leg only took ${limbs[high].load} N`)
    assert.ok(pelvis.y > hips + 0.08, `${where} hips only rose ${pelvis.y - hips} m`)
    assert.ok(c.leg(high) > bent + 0.03, `${where} high leg did not extend`)
    assert.ok(fastest > 0.15 && fastest < 0.8, `${where} hips moved at ${fastest} m/s`)
    const { x, y } = target.point
    assert.ok(Math.hypot(limbs[hand].tip.x - x, limbs[hand].tip.y - y) < 0.006, `${where} still short`)
    assert.ok(!limbs[hand].contact && game.moves === c.moves && c.grades.length === 0, `${where} auto-placed`)
    assert.ok(limbs[low].tip.z > holds[low].z + 0.04 && game.pose.panic < 0.05)

    assert.ok(c.input.release(true))
    c.run(110)
    assert.ok(limbs[hand].contact && limbs[hand].tip.equals(target.point), `${where} missed the lip`)
    assert.deepEqual(c.grades, [`${hand}:good`])
    assert.equal(game.moves, c.moves + 1)
    assert.ok(!limbs[low].contact && c.planted(high))
    assert.equal(c.input.selected, low)
    c.run(720)
    assert.ok(game.falls === 0 && game.pose.panic < 0.05, `${where} could not hold the new position`)
  }
})

test('holding up on keys or a stick earns the same push; letting go early does not', () => {
  for (const reaching of [right, left]) {
    for (const strength of [1, 0.6]) {
      const c = climber(reaching)
      c.input.select(c.hand)
      let lifted = 0
      let height = 0
      for (let k = 1; k <= 420; k++) {
        c.input.drive(0, strength, step)
        c.game.tick()
        if (!lifted && !c.limbs[c.low].contact) lifted = k
        if (k === 130) height = c.limbs[c.hand].tip.y
      }
      assert.ok(lifted > 150 && lifted < 330, `hand ${c.hand} at ${strength}: ${lifted}`)
      assert.ok(c.limbs[c.hand].tip.y > height + 0.08)
      assert.ok(c.planted(c.high) && c.game.falls === 0 && c.game.moves === c.moves)
    }
    const c = climber(reaching)
    c.input.select(c.hand)
    for (let k = 0; k < 480; k++) {
      c.input.drive(0, k < 110 ? 1 : 0, step)
      c.game.tick()
      assert.ok(c.planted(c.low), `released keys still pushed on tick ${k}`)
    }
  }
})

test('quick grips, sideways reaches, hovering, crouching and level feet keep both shoes on', () => {
  const stay = (c: ReturnType<typeof climber>, what: string, ticks = 360) =>
    c.run(ticks, (k) =>
      assert.ok(c.planted(c.low) && c.planted(c.high), `${what} lifted a shoe on tick ${k}`),
    )

  for (const reaching of [right, left]) {
    const quick = climber(reaching)
    quick.start()
    quick.run(60)
    quick.input.release(true)
    stay(quick, 'a quick grip')

    const sideways = climber(reaching)
    const away = reaching.hand ? 1 : -1
    const { root } = sideways.limbs[reaching.hand]
    sideways.input.select(reaching.hand)
    sideways.input.point(wall.contact(root.x + away * 0.85, root.y + 0.12, false))
    stay(sideways, 'a sideways reach')

    const hover = climber(reaching)
    hover.game.lift(reaching.hand, true)
    stay(hover, 'a hovering hand')

    const near = climber(reaching)
    near.input.select(reaching.hand)
    near.input.point(wall.contact(root.x, root.y + 0.4, false))
    stay(near, 'a hold within reach')

    const crouch = climber(reaching)
    crouch.start()
    crouch.game.lean.y = -1
    stay(crouch, 'a crouch')
  }

  const level = climber(left)
  level.input.select(2)
  level.input.point(wall.contact(-0.35, 0.46, true))
  level.run(80)
  assert.ok(level.input.release(true))
  level.run(110)
  const feet = [level.limbs[2].tip.clone(), level.limbs[3].tip.clone()]
  level.input.select(0)
  level.input.point(wall.contact(0.1, 2.3, false))
  level.run(360, (k) =>
    assert.ok(
      feet.every((at, i) => level.limbs[i + 2].contact && level.limbs[i + 2].tip.equals(at)),
      `level feet lifted a shoe on tick ${k}`,
    ),
  )
})

test('the push also works on Sunward Flake and Split Pillar, with the high foot on either side', () => {
  const pillar = splitPillar()
  const reaches: Reach[] = [
    { face: rock, from: 'lower-left', hand: 1, high: 2, aim: [-0.76, 2.45], before: [[2, -1.401, 0.795]] },
    { face: rock, hand: 0, high: 3, aim: [-0.139, 1.949], before: [] },
    { face: pillar, hand: 1, high: 3, aim: [0.228, 1.875], before: [] },
  ]
  for (const reaching of reaches) {
    const c = climber(reaching)
    const where = `hand ${c.hand} at ${reaching.aim}`
    const hips = c.pelvis.y
    c.rise()
    c.run(130)
    assert.ok(c.pelvis.y > hips + 0.2, `${where} hips only rose ${c.pelvis.y - hips} m`)
    assert.ok(c.input.release(true))
    c.run(110)
    assert.ok(c.limbs[c.hand].contact && c.limbs[c.hand].tip.equals(c.target.point), `${where} missed`)
    assert.ok(c.planted(c.high) && c.game.moves === c.moves + 1 && c.game.falls === 0, where)
  }
})

test('a smear, a palm, a tired arm, a threatened slip, a cam draw or a rest cannot start the push', () => {
  const smear = climber({ ...right, before: [[2, -0.28, 0.58]] })
  assert.equal(smear.limbs[2].grip, 'smear')
  smear.start()
  smear.run(300, () => assert.ok(smear.planted(smear.low)))
  assert.ok(smear.limbs[1].tip.distanceTo(smear.target.point) > 0.1)

  const slipping = climber(left)
  slipping.start()
  slipping.run(300, () => {
    assert.ok(slipping.planted(slipping.low))
    slipping.game.pose.panic = 0.1
  })

  const palm = climber(left)
  palm.input.select(1)
  palm.input.point(wall.contact(0.5, 1.66, false))
  palm.run(70)
  assert.ok(palm.input.release(true))
  palm.run(110)
  assert.equal(palm.limbs[1].grip, 'smear')
  palm.start()
  palm.run(260, () => assert.ok(palm.planted(palm.low)))

  const tired = climber(left)
  tired.limbs[1].fatigue = 0.96
  tired.start()
  tired.run(220, () => assert.ok(!tired.limbs[1].contact || tired.planted(tired.low)))

  const gear = climber(left)
  gear.game.drawCam(0, 0, gear.limbs[0].tip.clone(), gear.target)
  gear.run(360, () => assert.ok(gear.planted(gear.low)))

  const rest = climber(left)
  rest.start()
  rest.run(80)
  assert.ok(rest.game.setRelaxing(true))
  rest.run(300, () => assert.ok(rest.planted(rest.low)))
  assert.ok(rest.planted(rest.hand))
})

test('cancelling lowers the climber and puts the hand and low shoe back, before or after the toe leaves', () => {
  for (const reaching of [right, left]) {
    for (const stage of ['loading', 'risen'] as const) {
      const c = climber(reaching)
      const { limbs, low, hand } = c
      const height = c.pelvis.y
      c.start()
      const neutral = limbs[low].end.y - limbs[low].tip.y
      if (stage === 'loading') {
        for (let k = 0; k < 260 && limbs[low].end.y - limbs[low].tip.y < neutral + 0.03; k++) c.run(1)
        assert.ok(c.planted(low))
      } else {
        c.rise()
        c.run(50)
      }
      c.input.cancel()
      c.run(200)
      const where = `${stage} hand ${hand}`
      assert.ok(c.planted(hand) && c.planted(low) && c.planted(c.high), where)
      assert.equal(c.game.moving, null, where)
      assert.ok(c.game.moves === c.moves && !c.game.falls && c.grades.length === 0, where)
      assert.ok(Math.abs(c.pelvis.y - height) < 0.01, `${where} settled ${c.pelvis.y - height} m away`)
      assert.ok(Math.abs(limbs[low].end.y - limbs[low].tip.y - neutral) < 0.002, `${where} heel stayed up`)
      assert.ok(limbs[low].load > 80, `${where} shoe took no weight`)
    }
  }
})

test('undoing the grip puts the hand and the low shoe back on either side', () => {
  for (const reaching of [right, left]) {
    const c = climber(reaching)
    const { game, input, low, hand } = c
    c.rise()
    c.run(90)
    assert.ok(input.release(true))
    c.run(110)
    assert.equal(game.moves, c.moves + 1)
    input.cancel(true)
    c.run(200)
    assert.ok(c.planted(hand) && c.planted(low), `hand ${hand} undo`)
    assert.ok(game.moves === c.moves && game.falls === 0)
  }
})

test('stepping the freed shoe back onto its own hold never scores', () => {
  const c = climber(right)
  const { game, input, limbs, low, hand } = c
  c.rise()
  input.point(wall.contact(c.holds[hand].x, c.holds[hand].y + 0.05, false))
  c.run(70)
  assert.ok(input.release(true))
  c.run(120)
  const moves = game.moves
  assert.equal(input.selected, low)
  input.point(wall.contact(c.holds[low].x, c.holds[low].y, true))
  c.run(90)
  assert.ok(input.release(true))
  c.run(120)
  assert.ok(limbs[low].contact && limbs[low].tip.distanceTo(c.holds[low]) < 0.013)
  assert.ok(game.moves === moves && game.falls === 0)
})

test('letting go during the push still finishes the reach', () => {
  for (const reaching of [right, left]) {
    for (const stage of ['loading', 'lifting'] as const) {
      const c = climber(reaching)
      const { game, limbs, hand, target } = c
      if (stage === 'lifting') c.rise()
      else {
        c.start()
        c.run(130)
      }
      assert.ok(limbs[hand].tip.distanceTo(target.point) > 0.05)
      assert.ok(c.input.release(true))
      c.run(100)
      assert.ok(limbs[hand].contact && limbs[hand].tip.equals(target.point), `${stage} hand ${hand}`)
      assert.ok(game.moves === c.moves + 1 && game.falls === 0)
    }
  }
})

test('a slipping hand stops the push and puts the low shoe back while the reach stays live', () => {
  for (const reaching of [right, left]) {
    const c = climber(reaching)
    const { game, limbs, hand, low } = c
    const held = (1 - hand) as Limb
    c.rise()
    c.run(10)
    c.run(40, () => (limbs[held].fatigue = 1))
    assert.ok(game.pose.panic > 0.12 && !limbs[low].contact)
    limbs[held].fatigue = 0.4
    c.run(110)
    assert.ok(c.planted(low) && c.planted(held) && c.planted(c.high), `hand ${hand}`)
    assert.ok(c.input.live === hand && game.moves === c.moves && game.falls === 0)
  }
})

test('the freed shoe goes back on with the keys, and offering it does not lower the hips', () => {
  for (const reaching of [right, left]) {
    for (const offered of [true, false]) {
      const c = climber(reaching)
      const { game, input, limbs, low, pelvis } = c
      const where = `hand ${c.hand}, offered ${offered}`
      c.rise()
      c.run(60)
      assert.ok(input.release(true))
      c.run(150)
      assert.equal(input.selected, low)
      if (offered) {
        const hips = pelvis.clone()
        assert.ok(input.offerNext())
        c.run(120, () => assert.ok(pelvis.distanceTo(hips) < 0.02, `${where} moved the hips`))
        assert.ok(input.live === low && !limbs[low].contact)
      }
      for (let k = 0; k < 43; k++) {
        input.drive(0, 1, step)
        game.tick()
      }
      assert.equal(input.live, low)
      assert.ok(input.release(false))
      c.run(60)
      assert.ok(limbs.every((limb) => limb.contact) && game.falls === 0, where)
      assert.equal(game.moves, c.moves + 2)
    }
  }
})

test('the aim can change during the push, and the trailing shoe is offered next and scores on a new hold', () => {
  for (const [reaching, x, y] of [
    [right, 0.405, 0.67],
    [left, -0.35, 0.46],
  ] as const) {
    const c = climber(reaching)
    const { game, input, limbs, low, hand } = c
    c.rise()
    c.run(30)
    const lower = wall.contact(c.target.point.x + (hand ? 0.04 : -0.04), c.target.point.y - 0.2, false)
    input.point(lower)
    c.run(80)
    assert.equal(input.live, hand)
    assert.ok(Math.hypot(limbs[hand].tip.x - lower.point.x, limbs[hand].tip.y - lower.point.y) < 0.01)
    input.point(c.target)
    c.run(130)
    assert.ok(input.release(true))
    c.run(110)
    assert.ok(limbs[hand].tip.equals(c.target.point) && limbs[hand].contact)
    assert.ok(input.offerNext())
    assert.equal(input.live, low)
    c.run(40)
    assert.ok(!limbs[low].contact && game.moves === c.moves + 1)
    const foothold = wall.contact(x, y, true)
    input.point(foothold)
    c.run(100)
    assert.ok(input.release(true))
    c.run(120)
    assert.ok(limbs[low].contact && limbs[low].tip.equals(foothold.point), `shoe ${low}`)
    assert.equal(game.moves, c.moves + 2)
    assert.equal(game.falls, 0)
  }
})

test('the push has a limit and waits there without a slip', () => {
  for (const [reaching, aim] of [
    [right, [0.45, 2.52]],
    [left, [0.1, 2.085]],
  ] as const) {
    const c = climber({ ...reaching, aim })
    c.start()
    c.run(96)
    const hips = c.pelvis.y
    const tip = c.limbs[c.hand].tip.y
    c.run(900, () => {
      assert.ok(c.planted(c.high) && c.planted((1 - c.hand) as Limb))
      assert.ok(c.leg(c.high) < reach[c.high] - 0.02, 'the driving leg should not lock')
    })
    assert.ok(c.pelvis.y > hips + 0.12 && c.pelvis.y < hips + 0.33, `rose ${c.pelvis.y - hips} m`)
    assert.ok(c.limbs[c.hand].tip.y > tip + 0.1 && c.limbs[c.hand].tip.y < tip + 0.36)
    assert.ok(c.game.falls === 0 && c.game.pose.panic < 0.1 && !c.limbs[c.low].contact)
  }
})
