import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Mesh, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { copperRift, stationFor } from '../../../../tests/granite'
import { Climb } from '../../climbing'
import { Belay } from '../../rope'
import { Alpinist } from '../alpinist'
import { Hand } from '../alpinist/hands'
import { Wardrobe } from '../wardrobe'

const wall = copperRift()
const bytes = await readFile(new URL('../../../../public/hand/climber.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
const source = model.scene.getObjectByName('Hand')
assert.ok(source instanceof SkinnedMesh)
const dt = 1 / 60

function stance() {
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  for (let i = 0; i < 240; i++) game.tick()
  return game
}

test('a regrip rolls between individual fingers with a pause before the next sequence', () => {
  const arm = stance().pose.limbs[1]
  const hand = new Hand(1, source, wall.height)
  hand.update(arm, 0)
  const planted = hand.pads.map((v) => v.clone())
  const lifts: { frame: number; finger: number; peak: number }[] = []
  let last = -1
  for (let frame = 1; frame <= 1200; frame++) {
    hand.update(arm, dt, frame * dt)
    const distances = hand.pads.map((pad, i) => pad.distanceTo(planted[i]))
    const finger = distances.findIndex((d) => d > 0.001)
    if (finger >= 0) {
      assert.equal(distances.filter((d) => d > 0.001).length, 1)
      assert.notEqual(finger, 1, 'the middle finger lost the edge')
      if (finger !== last) lifts.push({ frame, finger, peak: 0 })
      const lift = lifts.at(-1)!
      lift.peak = Math.max(lift.peak, distances[finger])
    }
    last = finger
  }
  const starts = lifts.map((lift, i) => i && (lift.frame - lifts[i - 1].frame) * dt)
  assert.ok(
    lifts.every(({ peak }) => peak > 0.004 && peak < 0.011),
    JSON.stringify(lifts),
  )
  assert.ok(starts.some((gap, i) => gap > 0.3 && gap < 0.75 && lifts[i].finger !== lifts[i - 1].finger))
  assert.ok(
    starts.some((gap) => gap > 4),
    'no stillness between regrips',
  )
})

test('strain and a restarted clock interrupt a flex without leaving a second finger queued', () => {
  const arm = stance().pose.limbs[1]
  for (const interrupted of ['strain', 'reset']) {
    const hand = new Hand(1, source, wall.height)
    hand.update(arm, 0)
    const planted = hand.pads.map((v) => v.clone())
    const moved = () => Math.max(...hand.pads.map((v, i) => v.distanceTo(planted[i])))
    let frame = 0
    while (++frame < 480 && moved() < 0.002) hand.update(arm, dt, frame * dt)
    assert.ok(moved() >= 0.002)
    if (interrupted === 'strain') arm.strain = 0.05
    else frame = 0
    for (let i = 0; i < 90; i++) {
      if (i === 8) arm.strain = 0
      hand.update(arm, dt, ++frame * dt)
      if (i >= 6) assert.ok(moved() < 0.0005, interrupted)
    }
  }
})

test('a shoulder settles before the lighter wrist flicks around the same grip, with long quiet gaps', () => {
  const p = stance().pose
  const original = JSON.stringify(p)
  const climber = new Alpinist(wall.height, source)
  const clothes = new Wardrobe()
  const knit = clothes.group.getObjectByName('Fir • stranded wool')
  assert.ok(knit instanceof Mesh)
  const cloth = knit.geometry.getAttribute('position')
  const left = climber.group.getObjectByName('Left hand')!
  const right = climber.group.getObjectByName('Right hand')!
  const arm = p.limbs[1]
  assert.ok(arm.load < p.limbs[0].load)
  climber.update(p, 0, 0, false)
  clothes.update(p, 0, climber.forearmAxes)
  const still = cloth.clone()
  const pad = climber.pads[6].clone()
  const point = new Vector3()
  const rest = new Vector3()
  const bursts: number[] = []
  let last = -10,
    sign = 0,
    reversals = 0,
    shoulder = 0
  for (let frame = 1; frame <= 48 * 30; frame++) {
    const time = frame / 30
    climber.update(p, time, 1 / 30, false)
    if (!bursts.length) {
      clothes.update(p, time, climber.forearmAxes)
      for (let i = Math.ceil(cloth.count / 2); i < cloth.count; i += 5) {
        point.fromBufferAttribute(cloth, i)
        shoulder = Math.max(shoulder, point.distanceTo(rest.fromBufferAttribute(still, i)))
      }
    }
    const x = right.position.x - arm.end.x
    assert.ok(Math.abs(right.position.distanceTo(arm.tip) - arm.end.distanceTo(arm.tip)) < 1e-6)
    assert.ok(right.position.distanceTo(arm.end) < 0.026 && left.position.distanceTo(p.limbs[0].end) < 0.006)
    assert.ok(climber.pads[6].distanceTo(pad) < 0.006, 'middle pad slid off the lip')
    if (Math.abs(x) < 0.006) continue
    if (time - last > 1) {
      bursts.push(time)
      sign = 0
    }
    if (sign && Math.sign(x) !== sign) reversals++
    sign = Math.sign(x)
    last = time
  }
  assert.ok(shoulder > 0.006 && shoulder < 0.022, `shoulder shifted ${shoulder} m`)
  assert.ok(bursts[0] > 10 && bursts[0] < 20 && bursts[1] - bursts[0] > 12, JSON.stringify(bursts))
  assert.ok(bursts.length <= 3 && reversals >= 3 * bursts.length, JSON.stringify({ bursts, reversals }))
  assert.equal(JSON.stringify(p), original)
})

test('the left hand can shake only if the other hand and both shoes have support to spare', () => {
  const p = stance().pose
  const [left, right, shoe] = p.limbs
  const climber = new Alpinist(wall.height, source)
  const wrist = climber.group.getObjectByName('Left hand')!.position
  const shakes = () => {
    climber.update(p, 0, 0, false)
    for (let i = 1; i <= 400; i++) {
      climber.update(p, i / 20, 1 / 20, false)
      if (wrist.distanceTo(left.end) > 0.008) return true
    }
    return false
  }
  left.load = 126
  right.load = 175
  assert.ok(shakes())
  left.load = 170
  assert.ok(!shakes(), 'both hands are busy')
  left.load = 126
  const support = shoe.load
  shoe.load = 50
  assert.ok(!shakes(), 'a shoe is barely weighted')
  shoe.load = support
  right.grip = 'sloper'
  assert.ok(!shakes(), 'the other hand is on a sloper')
})

test('moving a shoe, losing support, strain and reset cancel idle motion until the climber settles', () => {
  const p = stance().pose
  const climber = new Alpinist(wall.height, source)
  const wrist = climber.group.getObjectByName('Right hand')!.position
  const arm = p.limbs[1]
  const foot = p.limbs[2]
  for (const interruption of ['motion', 'support', 'strain', 'reset']) {
    climber.update(p, 0, 0, false)
    const pad = climber.pads.map((v) => v.clone())
    let time = 0
    while (time < 20 && wrist.distanceTo(arm.end) < 0.01) {
      time += dt
      climber.update(p, time, dt, false)
    }
    assert.ok(time < 20, 'wrist never shook')
    if (interruption === 'support') foot.contact = false
    if (interruption === 'strain') arm.strain = 0.08
    if (interruption === 'reset') time = 0
    for (let i = 0; i < (interruption === 'reset' ? 90 : 1200); i++) {
      if (interruption === 'motion') foot.tip.x += i % 2 ? 0.003 : -0.003
      time += dt
      climber.update(p, time, dt, false)
      assert.ok(wrist.equals(arm.end), interruption)
      if (i > 14)
        assert.ok(
          climber.pads.every((v, j) => v.distanceTo(pad[j]) < 0.001),
          interruption,
        )
    }
    foot.contact = true
    arm.strain = 0
  }
})

test('a real shake-out can start during an idle one and returns to the original grip without scoring', () => {
  const game = stance()
  const climber = new Alpinist(wall.height, source)
  const wrist = climber.group.getObjectByName('Right hand')!.position
  const arm = game.pose.limbs[1]
  const hold = arm.tip.clone()
  const draw = () => {
    game.tick()
    game.tick()
    climber.update(game.pose, game.time, dt, false)
  }
  draw()
  while (game.time < 22 && wrist.distanceTo(arm.end) < 0.01) draw()
  assert.ok(game.time < 22 && game.moving === null && arm.contact && arm.tip.equals(hold))
  game.shakeOut()
  draw()
  assert.ok(wrist.equals(arm.end), 'the manual shake should take over as the hand unloads')
  for (let i = 1; i < 30; i++) draw()
  assert.ok(!arm.contact && arm.hang > 0.9 && wrist.equals(arm.end))
  for (let i = 0; i < 100; i++) draw()
  assert.ok(arm.contact && arm.tip.equals(hold))
  assert.equal(game.moves + game.falls, 0)
})
