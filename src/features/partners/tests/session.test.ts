import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Pose } from '../../../core/rig'
import { RopeTeam } from '../session'
import type { LinkOptions, RopeLink } from '../transport'
import { decode, encode } from '../frames'

const invite = 'abcd'.repeat(8)
const frame = (load = 0) => ({
  pose: new Pose(),
  sites: [],
  load,
  resting: false,
  line: [new Vector3(), new Vector3(1, 4.8, 0.25)],
})

test('a substitute transport only gets live states at the wire cadence, with slower paused heartbeats', async () => {
  const sent: number[][] = []
  let closed = 0,
    sampled = 0
  let peer: LinkOptions
  const team = new RopeTeam(async (options) => {
    peer = options
    options.onState('waiting')
    return { seat: 1, invite, send: (data) => sent.push(data), leave: () => closed++ }
  })
  const local = () => {
    sampled++
    return frame(15)
  }
  team.publish(0, local)
  assert.equal(sampled, 0)
  await team.start(invite)
  assert.equal(peer!.invite, invite)
  assert.equal(team.state, 'waiting')
  assert.equal(team.seat, 1)
  assert.equal(team.invite, invite)
  for (let i = 0; i < 120; i++) team.publish((i * 1000) / 120, local)
  assert.ok(sampled >= 28 && sampled <= 31)
  const running = sampled
  for (let i = 120; i < 240; i++) team.publish((i * 1000) / 120, local, true)
  assert.ok(sampled - running >= 3 && sampled - running <= 6)
  assert.equal(sent.length, sampled)
  assert.equal(decode(sent[0])!.load, 15)
  peer!.onState('paired')
  peer!.onFrame(encode(frame(610)))
  assert.equal(team.advance(0.02)?.load, 610)
  peer!.onFrame([1, 2])
  assert.equal(team.advance(0.02), null)
  peer!.onFrame(encode(frame(720)))
  peer!.onState('reconnecting')
  assert.equal(team.advance(0.02), null)
  peer!.onState('paired')
  peer!.onFrame(encode(frame(555)))
  peer!.onFrame(null)
  assert.equal(team.advance(0.02), null)
  team.leave()
  peer!.onFrame(encode(frame(600)))
  peer!.onState('paired')
  team.publish(3000, local)
  assert.equal(closed, 1)
  assert.equal(sent.length, sampled)
  assert.equal(team.state, 'solo')
  assert.equal(team.seat, null)
  assert.equal(team.invite, undefined)
  assert.equal(team.advance(0.02), null)
})

test('missing render frames release stale tension but keep a connected climber until departure', async (t) => {
  let now = 0
  t.mock.method(performance, 'now', () => now)
  let peer!: LinkOptions
  const team = new RopeTeam(async (options) => {
    peer = options
    return { invite, seat: 0, send: () => {}, leave: () => {} }
  })
  await team.start()
  peer.onState('paired')
  const resting = frame(520)
  resting.resting = true
  resting.pose.pelvis.set(-1.08, 0.91, 0.3)
  peer.onFrame(encode(resting))
  assert.equal(team.advance(0.016)?.load, 520)
  now = 800
  assert.equal(team.advance(0.016)?.load, 520)
  now = 1400
  const idle = team.advance(0.016)
  assert.ok(idle?.resting && idle.pose.pelvis.equals(resting.pose.pelvis))
  assert.equal(idle.load, 0)
  now = 300_000
  assert.deepEqual(team.advance(0.016)?.line, resting.line)
  assert.equal(team.state, 'paired')
  peer.onFrame(encode(frame(400)))
  assert.equal(team.advance(0.016)?.load, 400)
  peer.onState('waiting')
  assert.equal(team.advance(0.016), null)
})

test('cancelling a pending admission releases its eventual seat and ignores its callbacks', async () => {
  let admit!: (link: RopeLink) => void
  const pending = new Promise<RopeLink>((resolve) => {
    admit = resolve
  })
  let closed = 0
  let stale: LinkOptions
  const team = new RopeTeam((options) => {
    stale = options
    return pending
  })
  const attempt = team.start()
  assert.equal(team.state, 'connecting')
  team.leave()
  stale!.onState('waiting')
  admit({ invite, seat: 0, send: () => {}, leave: () => closed++ })
  await attempt
  assert.equal(team.state, 'solo')
  assert.equal(team.invite, undefined)
  assert.equal(closed, 1)
})

test('bad and full links fail clearly and the same session can later create a team', async () => {
  let calls = 0
  const team = new RopeTeam(async (options) => {
    calls++
    if (options.invite) throw Error('This rope team is full.')
    options.onState('waiting')
    return { invite, seat: 0, leave: () => {}, send: () => {} }
  })
  await team.start('bad')
  assert.equal(calls, 0)
  assert.equal(team.state, 'failed')
  assert.match(team.error, /invalid/i)
  await team.start(invite)
  assert.match(team.error, /full/)
  assert.equal(team.seat, null)
  await team.start()
  assert.equal(team.error, '')
  assert.equal(team.seat, 0)
})

test('a solo preview without an invite endpoint explains how to start co-op, unlike an expired link', async (t) => {
  const responses = [
    new Response(null, { status: 404 }),
    new Response('<html>Solo build</html>', { headers: { 'Content-Type': 'text/html' } }),
    new Response('Invalid or expired invite.', { status: 404 }),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift()!)
  const team = new RopeTeam()
  for (let attempt = 0; attempt < 2; attempt++) {
    await team.start()
    assert.equal(team.state, 'failed')
    assert.match(team.error, /npm run dev:local/)
    assert.equal(team.seat, null)
  }
  await team.start(invite)
  assert.equal(team.error, 'Invalid or expired invite.')
})
