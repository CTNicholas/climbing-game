import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Climb } from '../../climbing'
import { Protection } from '../../protection'
import { Belay } from '../../rope'
import { rock, station } from '../../../../tests/granite'
import { decode, encode, interpolate, type Snapshot } from '../frames'

function start() {
  const rope = new Belay(rock.height, station)
  const game = new Climb(rock, rope)
  const gear = new Protection(game, rope)
  game.reset(true)
  const snapshot = (): Snapshot => {
    for (let i = 0; i < 150; i++) game.tick()
    rope.draw(game.pose.tie)
    return {
      pose: game.pose,
      load: rope.ownLoad,
      resting: game.status === 'resting',
      sites: gear.sites,
      line: rope.line(),
    }
  }
  return { snapshot, gear, game }
}

test('a real climb, cam, rest and fall fit in bounded packets with millimetre contacts and exact knots', () => {
  const { game, snapshot, gear } = start()
  const roundtrip = () => {
    const live = snapshot()
    const frame = encode(live)
    assert.ok(frame.length < 512 && frame.every(Number.isInteger))
    const other = decode(frame)
    assert.ok(other)
    assert.notEqual(other.pose, live.pose)
    assert.equal(other.resting, live.resting)
    assert.equal(other.pose.falling, live.pose.falling)
    assert.ok(Math.abs(other.load - live.load) <= 0.51)
    assert.ok(live.pose.chestQ.angleTo(other.pose.chestQ) < 0.001)
    assert.ok(other.line[0].equals(other.pose.tie))
    assert.ok(other.line.at(-1)!.distanceTo(station) < 0.001)
    for (const [i, a] of live.pose.limbs.entries()) {
      const b: typeof a = other.pose.limbs[i]
      assert.ok(a.tip.distanceTo(b.tip) < 0.001 && a.root.distanceTo(b.root) < 0.001)
      assert.equal(a.grip, b.grip)
      assert.equal(a.cam, b.cam)
      assert.ok(Math.abs(a.strain - b.strain) < 0.001)
      assert.equal(a.contact, b.contact)
      assert.ok(Math.abs(a.fatigue - b.fatigue) < 0.001)
      assert.ok(Math.abs(b.normal.length() - 1) < 0.00001)
    }
    assert.equal(other.sites.length, live.sites.length)
    for (const [i, s] of other.sites.entries()) {
      assert.ok(s.point.distanceTo(live.sites[i].point) < 0.001)
      assert.equal(s.clipped, live.sites[i].clipped)
      assert.equal(s.horizontal, !!live.sites[i].horizontal)
      if (s.clipped) assert.ok(other.line.some((v) => v.equals(s.clip)))
    }
    return other
  }
  const beforeDraw = roundtrip()
  assert.ok(gear.act('place').ok)
  const drawn = roundtrip()
  assert.ok(drawn.pose.limbs.some((c) => c.cam !== null))
  assert.equal(drawn.sites.length, 0)
  interpolate(beforeDraw, drawn, 1 / 60)
  assert.equal(beforeDraw.pose.limbs[1].cam, drawn.pose.limbs[1].cam)
  assert.ok(gear.act('place').ok)
  roundtrip()
  assert.ok(gear.act('place').ok)
  const remote = roundtrip()
  assert.ok(gear.act('rest').ok)
  const target = roundtrip()
  assert.ok(target.load > 300 && target.resting)
  const before = remote.pose.pelvis.y
  interpolate(remote, target, 1 / 60)
  assert.ok(remote.pose.pelvis.y < before && remote.pose.pelvis.y > target.pose.pelvis.y)
  assert.ok(remote.line[0].equals(remote.pose.tie))
  assert.ok(remote.line.some((v) => v.equals(remote.sites[0].clip)))
  for (let i = 0; i < 30; i++) interpolate(remote, target, 1 / 60)
  assert.ok(remote.pose.pelvis.distanceTo(target.pose.pelvis) < 0.001)
  assert.ok(gear.act('rest').ok)
  roundtrip()
  game.letGo()
  roundtrip()
})

test('invalid, incompatible and physically inconsistent snapshots cannot become partner state', () => {
  const { snapshot } = start()
  const player = snapshot()
  const good = encode(player)
  for (const packet of [
    [],
    [99, ...good.slice(1)],
    good.slice(1),
    good.slice(0, -1),
    [...good, 0],
    [...good.slice(0, -1), 100000],
    [...good.slice(0, -1), 1.2],
    [...good.slice(0, -1), Infinity],
    new Array(513).fill(0),
  ])
    assert.equal(decode(packet), null)
  assert.equal(decode(encode({ ...player, line: [] })), null)
  const cam = { slot: 2, point: new Vector3(), clip: new Vector3(1, 2, 3), clipped: true }
  assert.equal(decode(encode({ ...player, sites: [cam] })), null)
  cam.clipped = false
  assert.equal(decode(encode({ ...player, sites: [cam, cam] })), null)
  player.pose.limbs[0].cam = 2
  assert.equal(decode(encode(player)), null)
  player.pose.limbs[0].contact = false
  assert.equal(decode(encode({ ...player, sites: [cam] })), null)
  player.pose.limbs[1].contact = false
  player.pose.limbs[1].cam = 3
  assert.equal(decode(encode(player)), null)
  player.pose.limbs[1].cam = player.pose.limbs[0].cam = null
  player.pose.pelvisQ.set(0, 0, 0, 0)
  assert.equal(decode(encode(player)), null)
})
