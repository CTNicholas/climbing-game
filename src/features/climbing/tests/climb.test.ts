import assert from 'node:assert/strict'
import test from 'node:test'
import { Ray, Vector3 } from 'three'
import { Belay } from '../../rope'
import { Climb, step } from '../climb'
import type { Granite, Contact } from '../../rock'
import { reach, upper, lower } from '../anatomy'
import type { Limb } from '../../../core/rig'
import { rock as wall, station } from '../../../../tests/granite'
import { moves } from '../../../../tools/take.mjs'
import { Steering } from '../steering'

const limbs: Limb[] = [0, 1, 2, 3]

function setup() {
  const rope = new Belay(wall.height, station)
  const climb = new Climb(wall, rope)
  return { wall, rope, climb }
}

function tickFor(climb: Climb, frames: number) {
  for (let i = 0; i < frames; i++) climb.tick(step)
}

function sampleContacts(wall: Granite, limb: Limb, around: Vector3, radius: number, spacing: number) {
  const out: Contact[] = []
  for (let dx = -radius; dx <= radius; dx += spacing) {
    for (let dy = -radius; dy <= radius; dy += spacing) {
      const x = around.x + dx
      const y = around.y + dy
      if (Math.abs(x) > 1.76 || y < -2.2 || y > 5.55) continue
      out.push(wall.contact(x, y, limb >= 2))
    }
  }
  return out
}

function rankPreview(climb: Climb, limb: Limb, contact: Contact) {
  const preview = climb.preview(limb, contact)
  const score = preview === 'good' ? 3 : preview === 'thin' ? 2 : preview === 'poor' ? 1 : 0
  return { preview, score }
}

function findStrongTarget(climb: Climb, limb: Limb, minDistance: number) {
  const current = climb.supports[limb].patch
  if (!current) throw new Error(`Limb ${limb} is not planted`)
  const candidates = sampleContacts(climb.wall, limb, current.point, 0.36, 0.02)
  let best: Contact | null = null
  let bestScore = -1
  for (const c of candidates) {
    const moveDistance = c.point.distanceTo(current.point)
    if (moveDistance < minDistance) continue
    const { score } = rankPreview(climb, limb, c)
    if (score < 2) continue
    const weighted = score * 10 + c.purchase - moveDistance * 0.5
    if (weighted > bestScore) {
      bestScore = weighted
      best = c
    }
  }
  if (!best) throw new Error(`No strong target found for limb ${limb}`)
  return best
}

function findPoorNearStrong(climb: Climb, limb: Limb, strong: Contact) {
  const nearby = sampleContacts(climb.wall, limb, strong.point, 0.14, 0.01)
  let picked: Contact | null = null
  let nearest = Infinity
  for (const c of nearby) {
    const { preview } = rankPreview(climb, limb, c)
    if (preview !== 'poor') continue
    const d = c.point.distanceTo(strong.point)
    if (d < 0.03 || d > 0.18) continue
    if (d < nearest) {
      nearest = d
      picked = c
    }
  }
  if (!picked) throw new Error(`No poor patch found near strong patch for limb ${limb}`)
  return picked
}

function placeWithControls(climb: Climb, limb: Limb, target: Contact, aimFrames = 10, settleFrames = 260) {
  climb.lift(limb)
  for (let i = 0; i < aimFrames; i++) {
    climb.aim(limb, target)
    climb.tick(step)
  }
  climb.place(limb)
  let committed = false
  for (let i = 0; i < settleFrames; i++) {
    climb.tick(step)
    if (climb.movements[limb] === null) {
      committed = true
      break
    }
  }
  if (!committed) throw new Error(`Movement for limb ${limb} did not resolve`)
  const planted = climb.supports[limb].patch
  return {
    planted,
    plantedDistance: planted ? planted.point.distanceTo(target.point) : Infinity,
    stillContact: climb.pose.limbs[limb].contact,
  }
}

function segmentLengthInvariants(climb: Climb, tolerance = 0.09) {
  for (const i of limbs) {
    const chain = climb.pose.limbs[i]
    const upperLength = chain.root.distanceTo(chain.bend)
    const lowerLength = chain.bend.distanceTo(chain.end)
    assert.ok(
      Math.abs(upperLength - upper[i]) < tolerance,
      `upper segment drifted for limb ${i}: ${upperLength}`,
    )
    assert.ok(
      Math.abs(lowerLength - lower[i]) < tolerance,
      `lower segment drifted for limb ${i}: ${lowerLength}`,
    )
    const jointLength = chain.root.distanceTo(chain.end)
    assert.ok(jointLength <= reach[i] + 0.045, `joint overstretched for limb ${i}: ${jointLength}`)
  }
}

test('holds strongly over time, keeps planted contacts and supports hand/foot shifts', () => {
  const { climb } = setup()
  tickFor(climb, 120)
  for (const i of limbs) assert.ok(climb.pose.limbs[i].contact, `expected initial contact for limb ${i}`)

  const handTarget = findStrongTarget(climb, 1, 0.045)
  const footTarget = findStrongTarget(climb, 3, 0.04)
  const beforeMoves = climb.moves
  const handPlacement = placeWithControls(climb, 1, handTarget)
  const footPlacement = placeWithControls(climb, 3, footTarget)

  assert.ok(handPlacement.stillContact, 'hand lost contact after a strong shift')
  assert.ok(footPlacement.stillContact, 'foot lost contact after a strong shift')
  assert.ok(
    handPlacement.plantedDistance < 0.03,
    `hand failed to plant near target: ${handPlacement.plantedDistance}`,
  )
  assert.ok(
    footPlacement.plantedDistance < 0.03,
    `foot failed to plant near target: ${footPlacement.plantedDistance}`,
  )
  assert.ok(climb.moves >= beforeMoves + 1, 'expected at least one completed placement to count as a move')

  tickFor(climb, 420)
  assert.equal(climb.status, 'climbing')
  for (const i of [1, 3] as const) {
    const support = climb.supports[i].patch
    assert.ok(support, `limb ${i} support vanished during hold`)
    assert.ok(climb.pose.limbs[i].contact, `limb ${i} lost planted contact during hold`)
  }
  segmentLengthInvariants(climb)
})

test('smooth rock plants a weak friction hold while a neighboring edge gives more purchase', () => {
  const { climb } = setup()
  tickFor(climb, 120)
  const limb: Limb = 0
  const strong = findStrongTarget(climb, limb, 0.04)
  const poor = findPoorNearStrong(climb, limb, strong)

  const poorResult = placeWithControls(climb, limb, poor, 8, 340)
  const plantedPoor = poorResult.planted && poorResult.planted.point.distanceTo(poor.point) < 0.025
  assert.ok(plantedPoor && poorResult.stillContact, 'the palm should stay on smooth rock')
  assert.equal(poorResult.planted!.grip, 'smear')
  assert.ok(poorResult.planted!.purchase < 0.44)

  const strongResult = placeWithControls(climb, limb, strong, 8, 340)
  assert.ok(strongResult.planted, 'strong patch should produce a planted hold')
  assert.ok(strongResult.planted.purchase > poorResult.planted!.purchase)
  assert.ok(strongResult.stillContact, 'limb should remain in contact on strong patch')
  assert.ok(
    strongResult.plantedDistance < 0.03,
    `strong patch planted too far from target: ${strongResult.plantedDistance}`,
  )
})

test('an unclipped drop ends the attempt until the player resets, even after the lower rope takes the load', () => {
  const { climb, rope } = setup()
  tickFor(climb, 120)
  const startY = climb.pose.pelvis.y
  const input = new Steering(climb)
  assert.ok(rope.line().at(-1)!.y < Math.min(...climb.pose.limbs.map((c) => c.tip.y)))
  climb.letGo()
  for (const i of limbs) assert.equal(climb.pose.limbs[i].contact, false, `limb ${i} should release on letGo`)

  let peakTension = 0
  let caughtAt = -1
  for (let i = 0; i < 1400; i++) {
    climb.tick(step)
    peakTension = Math.max(peakTension, rope.tension)
    if (caughtAt < 0 && climb.status === 'caught') {
      caughtAt = i
      break
    }
  }

  assert.ok(peakTension > 480, `rope never loaded enough for a catch: ${peakTension}`)
  assert.ok(caughtAt >= 0, `climber never transitioned to caught (peak tension ${peakTension})`)
  assert.ok(
    climb.pose.pelvis.y < startY - 0.45,
    `fall was too small before catch: start=${startY} now=${climb.pose.pelvis.y}`,
  )
  assert.equal(climb.falls, 1)
  assert.ok(climb.needsReset)
  input.select(0)
  assert.equal(input.point(wall.contact(0, -1.4, false)), false)
  climb.lift(1)
  tickFor(climb, 480)
  assert.equal(climb.moving, null)
  assert.ok(climb.needsReset && climb.pose.limbs.every((limb) => !limb.contact))

  climb.reset()
  assert.equal(climb.status, 'climbing')
  assert.equal(climb.needsReset, false)
  assert.equal(climb.time, 0)
  assert.equal(climb.falls, 0)
  assert.equal(climb.moves, 0)
  assert.equal(rope.tension, 0)
  for (const i of limbs)
    assert.ok(climb.pose.limbs[i].contact, `limb ${i} did not recover contact after reset`)

  const recoveryTarget = findStrongTarget(climb, 1, 0.04)
  const recovery = placeWithControls(climb, 1, recoveryTarget)
  assert.ok(
    recovery.stillContact && recovery.plantedDistance < 0.03,
    'post-reset control placement did not recover',
  )
})

test('losing support before the hand reaches the piton aborts the clip and reset clears the attempt', () => {
  const { climb, rope } = setup()
  climb.reset(false, 'upper-right')
  tickFor(climb, 120)
  assert.ok(!climb.clipPiton())
  for (const [limb, x, y] of moves.slice(-8)) {
    const result = placeWithControls(climb, limb, wall.contact(x, y, limb >= 2), 60)
    assert.ok(result.stillContact)
    tickFor(climb, 55)
  }
  assert.ok(climb.clipPiton())
  tickFor(climb, 3)
  assert.equal(rope.clipped, false)
  climb.letGo()
  tickFor(climb, 260)
  assert.ok(!rope.clipped && climb.needsReset)
  climb.reset()
  assert.equal(climb.status, 'climbing')
  assert.ok(!rope.clipped && !climb.needsReset && !climb.summit)
})

test('granite contact patch aligns with physical surface and ray-hit triangle height', () => {
  const { wall } = setup()
  const probes = [
    { x: -0.72, y: 0.35, foot: false },
    { x: -0.22, y: 1.62, foot: true },
    { x: 0.31, y: 2.42, foot: false },
    { x: -0.56, y: 3.18, foot: true },
  ]
  for (const probe of probes) {
    const patch = wall.contact(probe.x, probe.y, probe.foot)
    const directHeight = wall.height(probe.x, probe.y)
    assert.ok(
      Math.abs(patch.point.z - directHeight) < 1e-9,
      `contact height mismatch at (${probe.x}, ${probe.y})`,
    )
    assert.ok(
      Number.isFinite(patch.normal.lengthSq()) && patch.normal.length() > 0.99,
      'contact normal should be unit length',
    )
    const ray = new Ray(new Vector3(probe.x, probe.y, directHeight + 1.2), new Vector3(0, 0, -1))
    const hit = wall.ray(ray, 3)
    assert.ok(hit, `ray missed wall at probe (${probe.x}, ${probe.y})`)
    if (!hit) continue
    assert.ok(
      Math.abs(hit.point.z - patch.point.z) < 1e-4,
      `ray/patch triangle height mismatch at (${probe.x}, ${probe.y})`,
    )
  }
})
