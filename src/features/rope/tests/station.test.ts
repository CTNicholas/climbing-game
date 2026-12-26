import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Vector3 } from 'three'
import { allPitches } from '../../../../tests/granite'
import { finishPitons, lowerStation, station } from '../belay/station'
import { RADIUS } from '../belay/strand'

const flat = () => 0

test('the lower brake and both summit draws clear the granite beside real holds on every face', () => {
  for (const load of allPitches) {
    const wall = load()
    const lower = lowerStation(wall.height)
    assert.ok(lower.y < -0.5)
    const clearance = lower.z - wall.height(lower.x, lower.y)
    assert.ok(clearance > 0.2 && clearance < 0.24, `${wall.face}: ${clearance}`)
    const pitons = finishPitons(wall.height)
    assert.equal(pitons.length, 2)
    assert.ok(pitons[0].x < lower.x && pitons[1].x > lower.x)
    for (const piton of pitons) {
      assert.ok(piton.y > 4.5)
      const local = wall.height(piton.x, piton.y)
      assert.ok(piton.z - local > 0.1 && piton.z - local < 0.17, `${wall.face}: local ${piton.z - local}`)
      for (let k = 1; k <= 7; k++) {
        const gap = piton.z - wall.height(piton.x, piton.y + k * 0.02)
        assert.ok(gap > 0.03, `${wall.face}: upper ${gap}`)
      }
      let best = 0
      for (let x = piton.x - 0.16; x <= piton.x + 0.16; x += 0.04)
        for (let y = piton.y - 0.16; y <= piton.y + 0.16; y += 0.04)
          best = Math.max(best, wall.contact(x, y, false).purchase)
      assert.ok(best >= 0.32, `${wall.face} ${piton.x.toFixed(3)}: ${best}`)
    }
  }
})

test('both hanging carabiners cradle the rope at its simulated knots and share the station meshes', () => {
  const pitons = finishPitons(flat)
  const group = station(flat, lowerStation(flat), pitons)
  assert.equal(group.children.length, 2)
  const steel = group.getObjectByName('Stainless hangers and locking carabiners')
  const sling = group.getObjectByName('Equalizing sling')
  assert.ok(steel instanceof Mesh)
  assert.ok(sling instanceof Mesh)
  const positions = steel.geometry.getAttribute('position')
  const tape = sling.geometry.getAttribute('position')
  const point = new Vector3()
  for (const target of pitons) {
    let nearest = Infinity
    for (let i = 0; i < positions.count; i++) {
      nearest = Math.min(nearest, point.fromBufferAttribute(positions, i).distanceTo(target))
    }
    assert.ok(Math.abs(nearest - RADIUS) < 0.0015, `${target.toArray()}: ${nearest}`)
    let lowest = Infinity
    let highest = -Infinity
    for (let i = 0; i < tape.count; i++) {
      if (Math.abs(tape.getX(i) - target.x) > 0.05 || tape.getY(i) < 4) continue
      lowest = Math.min(lowest, tape.getY(i))
      highest = Math.max(highest, tape.getY(i))
    }
    assert.ok(lowest > target.y + 0.06 && highest > target.y + 0.13)
  }
})

test('the steel blade enters the rock above each draw', () => {
  const pitons = finishPitons(flat)
  const steel = station(flat, lowerStation(flat), pitons).getObjectByName(
    'Stainless hangers and locking carabiners',
  )
  if (!(steel instanceof Mesh)) throw new Error('missing hardware mesh')
  const positions = steel.geometry.getAttribute('position')
  const point = new Vector3()
  for (const piton of pitons) {
    let minNear = Infinity
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i)
      if (Math.abs(point.x - piton.x) > 0.035 || Math.abs(point.y - piton.y - 0.17) > 0.04) continue
      minNear = Math.min(minNear, point.z)
    }
    assert.ok(minNear < 0, `${piton.x}: min z ${minNear}`)
  }
})
