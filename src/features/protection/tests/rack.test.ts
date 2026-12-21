import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Belay } from '../../rope'
import { Climb, step } from '../../climbing'
import { Rack } from '../rack'
import { rock, station } from '../../../../tests/granite'

function setup() {
  const game = new Climb(rock, new Belay(rock.height, station))
  const rack = new Rack()
  return { game, rack }
}

test('rack tracks pelvis and keeps tie-in aligned to pose tie point', () => {
  const { game, rack } = setup()
  for (let i = 0; i < 60; i++) game.tick(step)
  rack.update(game.pose, game.time, step)
  assert.deepEqual(rack.group.position.toArray(), game.pose.pelvis.toArray())
  const knot = rack.group.getObjectByName('Belay loop • tie-in')
  assert.ok(knot)
  if (!knot) return
  const world = new Vector3()
  knot.getWorldPosition(world)
  assert.ok(world.distanceTo(game.pose.tie) < 0.02)
})

test('draws and bag sway over movement without invalid rotations', () => {
  const { game, rack } = setup()
  const parts = rack.group.children.filter(
    (node) => node.name.startsWith('Draw ') || node.name === 'Chalk bag • waxed canvas',
  )
  const before = parts.map((node) => node.rotation.clone())
  for (let i = 0; i < 180; i++) {
    if (i === 30) game.lift(2)
    if (i > 30 && i < 70) game.aim(2, rock.contact(-0.31, 0.95, true))
    if (i === 70) game.place(2)
    game.tick(step)
    rack.update(game.pose, game.time, step)
  }
  let changed = 0
  for (let i = 0; i < parts.length; i++) {
    const now = parts[i].rotation
    if (now.x !== before[i].x || now.y !== before[i].y || now.z !== before[i].z) changed++
    assert.ok(Number.isFinite(now.x) && Number.isFinite(now.y) && Number.isFinite(now.z))
    assert.ok(now.x <= 0.02 && now.x >= -0.5)
    assert.ok(now.z <= 0.42 && now.z >= -0.42)
  }
  assert.ok(changed >= 3)
})
