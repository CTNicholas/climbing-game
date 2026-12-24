import assert from 'node:assert/strict'
import test from 'node:test'
import { copperRift, stationFor } from '../../../../tests/granite'
import { limbs } from '../../../core/rig'
import { Belay } from '../../rope'
import { Climb } from '../climb'

const wall = copperRift()

function stance() {
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  const run = (ticks: number) => {
    for (let j = 0; j < ticks; j++) game.tick()
  }
  run(120)
  return { game, run }
}

test('a balanced stance stays fresh; lifting a hand or foot tires its loaded partner over time', () => {
  for (const i of limbs) {
    const { game, run } = stance()
    const other = i ^ 1
    const working = game.pose.limbs[other]
    run(1200)
    assert.equal(working.fatigue, 0)
    const fresh = game.supports[other].capacity
    game.lift(i)
    run(12)
    assert.ok(working.fatigue < 0.005)
    run(348)
    assert.equal(game.pose.limbs[i].fatigue, 0)
    assert.ok(working.fatigue > 0.04 && working.fatigue < 0.2, `${i} lifted: ${working.fatigue}`)
    assert.ok(game.supports[other].capacity < fresh)
    assert.equal(game.falls, 0)
    game.reset()
    assert.equal(working.fatigue, 0)
  }
})

test('recovery is gradual and materially faster on a wall rest than after simply replacing the shoe', () => {
  const tired = () => {
    const { game, run } = stance()
    game.lift(2)
    run(480)
    game.cancelInput()
    run(72)
    return { game, run, leg: game.pose.limbs[3] }
  }
  const resting = tired()
  const waiting = tired()
  const start = resting.leg.fatigue
  assert.ok(start > 0.08)
  assert.ok(resting.game.setRelaxing(true))
  assert.equal(resting.leg.fatigue, start)
  resting.run(240)
  waiting.run(240)
  assert.ok(waiting.leg.fatigue < start)
  assert.ok(resting.leg.fatigue < waiting.leg.fatigue - 0.025)
  assert.equal(resting.game.falls + resting.game.moves, 0)
})
