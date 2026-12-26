import assert from 'node:assert/strict'
import test from 'node:test'
import { rock, station } from '../../../../tests/granite'
import { moves } from '../../../../tools/take.mjs'
import type { Limb } from '../../../core/rig'
import { Climb, Steering } from '../../climbing'
import { Belay } from '../../rope'
import { decode, encode } from '../frames'

const west: [Limb, number, number][] = [
  [2, -1.59, 0.6],
  [3, -1.095, 0.698],
  [0, -1.128, 2.172],
  [1, -0.919, 2.24],
  [2, -1.61, 1.125],
  [3, -0.8, 1.25],
  [0, -1.11, 2.5],
  [1, -0.822, 2.466],
  [2, -1.474, 1.582],
  [3, -0.764, 1.65],
  [0, -1.028, 2.904],
  [1, -0.962, 2.941],
  [2, -1.398, 1.778],
  [3, -0.74, 1.87],
  [0, -1.264, 3.332],
  [1, -0.674, 3.204],
  [2, -1.134, 2.17],
  [3, -0.812, 2.286],
  [0, -1.13, 3.708],
  [1, -0.874, 3.615],
  [2, -1.272, 2.572],
  [3, -0.593, 2.793],
  [0, -0.992, 3.794],
  [1, -0.686, 4.051],
  [2, -1.036, 2.91],
  [3, -0.58, 2.96],
  [0, -1.39, 4.43],
  [1, -0.716, 4.529],
]

test('two tied-in climbers can reach the upper break side by side on separate holds', () => {
  const players = [moves, west].map((route, seat) => {
    const rope = new Belay(rock.height, station)
    const game = new Climb(rock, rope)
    game.reset(seat === 1)
    return { game, rope, route, steer: new Steering(game) }
  })

  for (let n = -1; n <= Math.max(moves.length, west.length); n++) {
    const gestures = players.map(({ game, steer, route }) => {
      if (n === route.length) {
        assert.equal(game.status, 'climbing')
        assert.ok(game.clipPiton())
      }
      if (!route[n]) return
      const [i, x, y] = route[n]
      const from = game.pose.limbs[i].tip.clone()
      steer.select(i)
      return (step: number) => {
        if (step === 60) assert.ok(steer.grip(), `missed grip at move ${n + 1}`)
        if (step >= 60) return
        const t = Math.min(1, step / 45)
        steer.point(rock.contact(from.x + (x - from.x) * t, from.y + (y - from.y) * t, i >= 2))
      }
    })
    for (let tick = 0; tick < 134; tick++) {
      for (const [seat, { game }] of players.entries()) {
        gestures[seat]?.(tick)
        game.tick()
      }
      if (tick % 4) continue
      for (const [seat, { game, rope }] of players.entries()) {
        rope.draw(game.pose.tie)
        const other = decode(
          encode({
            pose: game.pose,
            sites: [],
            line: rope.line(),
            load: rope.ownLoad,
            resting: false,
          }),
        )
        assert.ok(other, `unreadable frame from seat ${seat} at move ${n + 1}`)
        if (game.status === 'sent') {
          const target = rope.pitons.find((p) => p.x < 0 === (seat === 1))!
          assert.ok(other.line.some((p) => p.distanceTo(target) < 0.001))
        }
        assert.ok(other.line.at(-1)!.distanceTo(station) < 0.001)
        players[1 - seat].rope.partnerLoad = other.load
      }
    }
    assert.ok(players[0].game.pose.pelvis.x - players[1].game.pose.pelvis.x > 0.65)
    for (const { game, route } of players) {
      assert.equal(game.moves, Math.min(n + 1, route.length))
      assert.equal(game.falls, 0)
    }
  }
  for (const { game } of players) assert.equal(game.status, 'sent')
})
