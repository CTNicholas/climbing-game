import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import type { Character } from '../../climber'
import { Climb } from '../../climbing'
import { Protection } from '../../protection'
import { Belay } from '../../rope'
import { rock, station } from '../../../../tests/granite'
import { decode, encode, interpolate, type Snapshot } from '../frames'
import { validFrame } from '../liveblocks'
import { RopeTeam } from '../session'
import type { LinkOptions } from '../transport'

const recorded = [
  2, 0, 0, 203, -458, -1071, 910, 370, -1059, 1325, 459, -1056, 1449, 467, -1053, 1573, 494, -1080, 1020, 217,
  323, 176, 146, 9992, 1060, 403, -155, 9934, 2546, -614, -90, 9650, -1233, 1403, 451, -1311, 1437, 152,
  -1194, 1660, 71, -1138, 1784, -3, 53, 467, 883, 1, 3, 165, 0, 0, 0, -878, 1385, 440, -728, 1390, 168, -852,
  1619, 124, -901, 1746, 50, 102, 148, 984, 1, 2, 160, 0, 0, 0, -1161, 908, 373, -1524, 715, 225, -1333, 340,
  180, -1406, 266, 18, 64, 252, 966, 1, 6, 274, 0, 0, 0, -981, 913, 367, -565, 826, 268, -797, 478, 210, -720,
  404, 51, -118, -81, 990, 1, 5, 206, 0, 0, 0, -1, -1, 0, 2, -1080, 1020, 217, 940, 4810, 22,
]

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
      character: 'woman',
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
    assert.equal(other.character, live.character)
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

test('a packet recorded before characters existed shows the man, and neither version accepts the other’s layout', () => {
  const [, ...body] = recorded
  const legacy = decode(recorded)
  assert.ok(legacy)
  assert.equal(legacy.character, 'man')
  assert.deepEqual(legacy.pose.pelvis.toArray(), [-1.071, 0.91, 0.37])
  assert.deepEqual(decode([3, 0, ...body]), legacy)
  assert.deepEqual(decode([3, 1, ...body]), { ...legacy, character: 'woman' })
  for (const packet of [
    [3, ...body],
    [2, 0, ...body],
    [2, 1, ...body],
    [1, ...body],
    [4, 0, ...body],
    [...recorded, 0],
    [...recorded, 0, 0, 0],
    [3, 1, ...body, 0],
    [3, 1, ...body, 0, 0, 0],
  ])
    assert.equal(decode(packet), null, `accepted ${packet.slice(0, 3)}… (${packet.length} numbers)`)
})

test('an unfamiliar character shows the man in the same pose, but a malformed one spoils the packet', () => {
  const [, ...body] = recorded
  const man = decode(recorded)
  assert.ok(man)
  for (const code of [2, 3, 255]) assert.deepEqual(decode([3, code, ...body]), man, `character ${code}`)
  const malformed: number[] = [...JSON.parse('[-1, 0.5, 256, "1", true, null]'), NaN, Infinity]
  for (const code of malformed) assert.equal(decode([3, code, ...body]), null, `character ${code}`)
})

test('losing or repeating any one number spoils a packet of either version', () => {
  for (const packet of [recorded, encode(start().snapshot())]) {
    assert.ok(decode(packet))
    for (let i = 0; i < packet.length; i++) {
      assert.equal(decode(packet.filter((_, k) => k !== i)), null, `lost ${i}`)
      assert.equal(decode(packet.flatMap((n, k) => (k === i ? [n, n] : n))), null, `repeated ${i}`)
    }
  }
})

test('the character adds one number, even with a full rack and the longest rope, and defaults to the man', () => {
  const { character, ...player } = start().snapshot()
  assert.equal(character, 'woman')
  const man = encode({ ...player, character: 'man' })
  const woman = encode({ ...player, character })
  assert.deepEqual(encode(player), man)
  assert.equal(woman.length, man.length)
  assert.equal(woman.filter((n, i) => n !== man[i]).length, 1)
  assert.equal(encode({ ...player, line: [player.pose.tie, station] }).length, recorded.length + 1)
  const sites = [0, 1, 2, 3, 4].map((slot) => ({
    slot,
    point: new Vector3(),
    clip: new Vector3(),
    clipped: false,
  }))
  const line = [player.pose.tie, ...Array.from({ length: 95 }, () => station)]
  const widest = encode({ ...player, character, sites, line })
  assert.ok(validFrame(widest))
  assert.equal(decode(widest)?.character, 'woman')
  assert.equal(decode(encode({ ...player, character, sites, line: [...line, station] })), null)
})

test('a partner switches character in one step while their pose keeps easing', () => {
  const player = start().snapshot()
  const shown = decode(encode({ ...player, character: 'man' }))
  const next = decode(encode(player))
  assert.ok(shown && next)
  const from = shown.pose.pelvis.x
  next.pose.pelvis.x += 0.2
  interpolate(shown, next, 0)
  assert.equal(shown.character, 'woman')
  assert.equal(shown.pose.pelvis.x, from)
  interpolate(shown, next, 1 / 60)
  assert.equal(shown.character, 'woman')
  assert.ok(shown.pose.pelvis.x > from && shown.pose.pelvis.x < next.pose.pelvis.x)
  const older = decode(recorded)
  assert.ok(older)
  interpolate(shown, older, 1 / 60)
  assert.equal(shown.character, 'man')
  assert.equal(next.character, 'woman')
})

test('both seats see each other’s own character over a substitute transport, live and paused', async () => {
  const peers: LinkOptions[] = []
  const teams = ([0, 1] as const).map(
    (seat) =>
      new RopeTeam(async (options) => {
        peers[seat] = options
        return {
          seat,
          invite: 'abcd'.repeat(8),
          send: (frame) => peers[1 - seat].onFrame(JSON.parse(JSON.stringify(frame))),
          leave: () => {},
        }
      }),
  )
  await Promise.all(teams.map((team) => team.start()))
  for (const { onState } of peers) onState('paired')
  const player = start().snapshot()
  const chosen: Character[] = ['woman', 'man']
  let now = 0
  const exchange = (paused: boolean) => {
    now += 250
    for (const [seat, team] of teams.entries())
      team.publish(now, () => ({ ...player, character: chosen[seat] }), paused)
    return teams.map((team) => team.advance(1 / 60)?.character)
  }
  assert.deepEqual(exchange(false), ['man', 'woman'])
  assert.deepEqual(exchange(true), ['man', 'woman'])
  chosen[1] = 'woman'
  assert.deepEqual(exchange(true), ['woman', 'woman'])
  chosen[0] = 'man'
  assert.deepEqual(exchange(false), ['woman', 'man'])
})
