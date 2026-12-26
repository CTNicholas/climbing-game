import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Vector3 } from 'three'
import { Belay } from '../belay'
import { ReturnStrand } from '../return'
import { Attachment, RADIUS, Strand } from '../belay/strand'

const dt = 1 / 120
const weight = 74 * 9.81
const flat = () => 0
const master = new Vector3(0.6, 5.2, 0.24)
const start = new Vector3(0, 0.9, 0.17)

function advance(p: Vector3, v: Vector3, force: Vector3, mass = 74) {
  v.y -= 9.81 * dt
  v.addScaledVector(force, dt / mass)
  p.addScaledVector(v, dt)
}

function fall(belay: Belay, from: Vector3, drawEvery = 0) {
  const p = from.clone(),
    v = new Vector3()
  let firstLoad = Infinity,
    peak = 0,
    drop = 0,
    lateSpeed = 0
  for (let i = 0; i < 720; i++) {
    const force = belay.step(dt, p, v, false)
    assert.equal(belay.tension, force.length())
    if (belay.tension > 100) firstLoad = Math.min(firstLoad, from.y - p.y)
    if (drawEvery && i % drawEvery === 0) belay.draw()
    advance(p, v, force)
    peak = Math.max(peak, belay.tension)
    drop = Math.max(drop, from.y - p.y)
    if (i > 600) lateSpeed = Math.max(lateSpeed, v.length())
  }
  return { firstLoad, peak, drop, lateSpeed, p, v, tension: belay.tension }
}

test('release consumes real slack, arrests progressively and resets independently of rendering', () => {
  const belay = new Belay(flat, master)
  belay.reset(start)
  const trial = fall(belay, start, 4)
  assert.ok(trial.firstLoad > 0.5 && trial.firstLoad < 0.7)
  assert.ok(trial.peak > 1800 && trial.peak < 3000)
  assert.ok(trial.drop > 0.95 && trial.drop < 1.35)
  assert.ok(Math.abs(trial.tension - weight) < 25)
  assert.ok(trial.p.x > start.x + 0.25, 'off-axis fall swings towards the master')
  belay.reset(start)
  assert.equal(belay.tension, 0)
  assert.deepEqual(fall(belay, start), trial)
})

test('an unobstructed vertical hang settles at the relaxed strain, including near the brake', () => {
  for (const distance of [4.3, 0.08]) {
    const p = master.clone()
    p.y -= distance
    const belay = new Belay(flat, master)
    belay.reset(p)
    const trial = fall(belay, p)
    const relaxed = distance + 0.6 + ((distance + 0.6 + 0.45) * weight) / 10_464
    assert.ok(Math.abs(master.y - trial.p.y - relaxed) < 0.012)
    assert.ok(Math.abs(trial.tension - weight) < 2)
    assert.ok(trial.lateSpeed < 0.025, `late speed ${trial.lateSpeed}`)
    assert.ok(trial.peak < 5500)
  }
})

test('controlled ascent, traverse and downclimb maintain slack without hauling the player', () => {
  const belay = new Belay(flat, master)
  const p = start.clone(),
    v = new Vector3()
  belay.reset(p)
  for (const goal of [
    new Vector3(0, 2.6, 0.17),
    new Vector3(-1.1, 2.6, 0.17),
    new Vector3(-0.4, 1.6, 0.17),
  ]) {
    v.subVectors(goal, p).multiplyScalar(0.5)
    for (let i = 0; i < 240; i++) {
      belay.step(dt, p, v, true)
      assert.ok(belay.tension < 60)
      p.addScaledVector(v, dt)
    }
  }
  for (let i = 0; i < 120; i++) belay.step(dt, p, v.setScalar(0), true)
  const trial = fall(belay, p)
  assert.ok(trial.firstLoad > 0.5 && trial.firstLoad < 0.72)
})

test('leading pays out from below and a fall runs past the last clip before loading it', () => {
  const lower = new Vector3(-0.2, -0.6, 0.18)
  const belay = new Belay(flat, lower)
  const guide = new Vector3(0, 1.2, 0.17)
  const tie = start.clone()
  belay.reset(tie)
  assert.equal(belay.clipped, false)
  assert.ok(belay.line().every((point) => point.y <= tie.y))
  belay.clip(guide, tie)
  assert.equal(belay.clipped, true)
  const v = new Vector3(0, 0.6, 0)
  for (let k = 0; k < 180; k++) {
    tie.addScaledVector(v, dt)
    belay.step(dt, tie, v, true)
    assert.ok(belay.tension < 60)
  }
  assert.ok(belay.line().at(-1)!.equals(lower))
  assert.ok(belay.line().some((p) => p.equals(guide)))
  const { firstLoad, peak, p } = fall(belay, tie)
  assert.ok(firstLoad > 1.2 && firstLoad < 1.5, `loaded after ${firstLoad} m`)
  assert.ok(peak > weight && p.y < guide.y)
})

test('the last guide is a top piton, ahead of the cams on both strands until reset', () => {
  const belay = new Belay(flat)
  const lower = new Vector3(-0.23, 1.48, 0.16)
  const higher = new Vector3(0.08, 3.12, 0.18)
  const tie = new Vector3(0.1, 3.95, 0.22)
  belay.reset(start)
  const station = belay.line().at(-1)!.clone()
  assert.ok(station.y < start.y)
  assert.equal(belay.pitons.length, 2)
  for (const piton of belay.pitons) {
    belay.route([lower, higher], tie)
    assert.ok(!belay.line().some((p) => p.equals(piton)))
    belay.clip(piton, tie)
    const path = belay.line()
    const indices = [tie, piton, higher, lower, station].map((q) => path.findIndex((p) => p.equals(q)))
    assert.ok(
      indices.every((k, i) => (i ? k > indices[i - 1] : k === 0)),
      indices.join(','),
    )
    const other = new ReturnStrand(flat, station)
    other.draw(tie, path, [lower, higher])
    assert.ok(other.points.some((p) => p.knot && p.position.equals(piton)))
    belay.reset(start)
    assert.ok(!belay.clipped && belay.line().every((p) => p.y <= start.y))
  }
})

test('two knots transfer their combined loads and the distributed rope weight to one station', () => {
  const lower = new Attachment(0, 74).at(new Vector3(0, 1, 0.15))
  const upper = new Attachment(1.8, 62).at(new Vector3(0, 2.8, 0.15))
  const anchor = new Attachment(4).at(new Vector3(0, 5, 0.15))
  const strand = new Strand(flat, [lower, upper, anchor])
  strand.reset()
  for (let i = 0; i < 720; i++) {
    strand.step(dt)
    for (const k of [lower, upper]) advance(k.position, k.velocity, k.force, k.mass)
  }
  assert.ok(Math.abs(lower.force.y - weight) < 1)
  assert.ok(Math.abs(upper.force.y - 62 * 9.81) < 1)
  assert.ok(Math.abs(-anchor.force.y - (74 + 62 + 4 * 0.055) * 9.81) < 0.15)
  assert.equal(upper.s, 1.8)
})

test('a loaded strand clears a lip and rock friction opposes sliding', () => {
  const ledge = (_x: number, y: number) => 0.32 * Math.exp(-(((y - 1.45) / 0.37) ** 2))
  const bottom = new Attachment(0).at(new Vector3(0, 0, 0.16))
  const top = new Attachment(2.85).at(new Vector3(0, 3, 0.16))
  const strand = new Strand(ledge, [bottom, top])
  strand.reset()
  for (let i = 0; i < 140; i++) {
    if (i >= 80) bottom.position.y -= 0.002
    strand.step(dt)
    for (const { position: p } of strand.points) assert.ok(p.z >= ledge(p.x, p.y) + RADIUS - 1e-8)
  }
  assert.ok(top.force.z > 40 && bottom.force.z > 40, 'both sides pull out around the rock')
  assert.ok(bottom.force.length() > top.force.length() + 20, 'the loaded side feels drag')
})

test('inputs remain untouched, and drawing reuses a shadow-casting tube and connected station', () => {
  const anchor = Object.freeze(master.clone()),
    tie = Object.freeze(start.clone()),
    v = Object.freeze(new Vector3())
  const belay = new Belay(flat, anchor)
  belay.reset(tie)
  const mesh = belay.group.getObjectByName('Dynamic strand')
  if (!(mesh instanceof Mesh)) throw new Error('Missing rope mesh')
  assert.ok(mesh.castShadow && mesh.receiveShadow)
  const vertices = mesh.geometry.getAttribute('position')
  const center = new Vector3()
  for (const [index, end] of [
    [0, tie],
    [vertices.count - 1, anchor],
  ] as const) {
    const distance = center.fromBufferAttribute(vertices, index).distanceTo(end)
    assert.ok(Math.abs(distance - RADIUS) < 1e-6)
  }
  const steel = belay.group.getObjectByName('Stainless hangers and locking carabiners')
  if (!(steel instanceof Mesh)) throw new Error('Missing station hardware')
  const bolts = new Set<number>()
  const metal = steel.geometry.getAttribute('position')
  for (let i = 0; i < metal.count; i++) {
    if (metal.getZ(i) < 0 && metal.getY(i) > anchor.y) bolts.add(Math.sign(metal.getX(i) - anchor.x))
  }
  assert.equal(bolts.size, 2, 'both bolts enter the rock above the master point')
  assert.ok(belay.group.getObjectByName('Equalizing sling'))
  belay.step(dt, tie, v, true)
  belay.draw()
  assert.equal(mesh.geometry.getAttribute('position'), vertices)
})

test('a clipped strand passes through every guide and takes up slack before a shorter fall', () => {
  const belay = new Belay(flat, master)
  const first = new Vector3(-0.23, 1.48, 0.16)
  const second = new Vector3(0.08, 1.62, 0.18)
  belay.reset(start)
  belay.route([first, second], start)
  const path = belay.line()
  assert.deepEqual(path[0], start)
  assert.deepEqual(path.at(-1), master)
  assert.ok(path.findIndex((p) => p.equals(second)) > 0)
  assert.ok(path.findIndex((p) => p.equals(first)) > path.findIndex((p) => p.equals(second)))
  const trial = fall(belay, start, 5)
  assert.ok(trial.firstLoad > 0.05 && trial.firstLoad < 0.25)
  assert.ok(trial.drop < 0.47)
  assert.ok(Math.abs(trial.tension - weight) < 35)
  belay.reset(start)
  assert.ok(!belay.line().some((p) => p.equals(second)))
  assert.ok(fall(belay, start).drop > 0.95)
})

test('sitting tensions even a short clipped span, then pays it out again without pulling the player off', () => {
  const belay = new Belay(flat, master)
  const guide = start.clone().add(new Vector3(0.04, 0.43, -0.055))
  const v = new Vector3()
  belay.route([guide], start)
  for (let i = 0; i < 260; i++) belay.step(dt, start, v, true, true)
  assert.ok(belay.tension > 400 && belay.tension < weight)
  for (let i = 0; i < 120; i++) belay.step(dt, start, v, true)
  assert.ok(belay.tension < 10)
})

test('shared load follows the nearest clip, does not feed back and clears on disconnect', () => {
  const belay = new Belay(flat, master)
  const v = new Vector3()
  belay.route([new Vector3(-0.2, 1.48, 0.18)], start)
  belay.partnerLoad = 3000
  let force = belay.step(dt, start, v, true)
  assert.ok(force.length() < 45)
  for (let i = 0; i < 90; i++) force = belay.step(dt, start, v, true)
  assert.ok(force.x < -10 && force.y > 100 && force.length() < 260)
  assert.ok(belay.ownLoad < 10)
  belay.partnerLoad = 0
  assert.ok(belay.step(dt, start, v, true).length() < 10)
})

test('the far end meets the other harness and the same station, keeping its carabiner on the line', () => {
  const other = new ReturnStrand(flat, master)
  const guide = new Vector3(0.2, 1.7, 0.11)
  const belay = new Belay(flat, master)
  belay.route([guide], start)
  const line = belay.line()
  const tie = start.clone().addScalar(0.004)
  other.draw(tie, line, [guide])
  const vertices = other.geometry.getAttribute('position')
  const point = new Vector3()
  for (const target of [tie, guide, master]) {
    let distance = Infinity
    for (let i = 0; i < vertices.count; i++)
      distance = Math.min(distance, point.fromBufferAttribute(vertices, i).distanceTo(target))
    assert.ok(Math.abs(distance - RADIUS) < 0.0001)
  }
  assert.deepEqual(line[0], start)
  assert.ok(other.castShadow)
})
