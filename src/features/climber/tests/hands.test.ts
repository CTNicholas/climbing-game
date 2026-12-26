import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Group, Line3, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH } from 'three-mesh-bvh'
import { Hand } from '../alpinist/hands'
import { Cuffs } from '../wardrobe/cuffs'
import { Climb } from '../../climbing'
import { Belay } from '../../rope'
import { Protection } from '../../protection'
import { Steering } from '../../climbing'
import { moves } from '../../../../tools/take.mjs'
import { rock, station } from '../../../../tests/granite'

const bytes = await readFile(new URL('../../../../public/hand/climber.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
const source = model.scene.getObjectByName('Hand')
assert.ok(source instanceof SkinnedMesh)
const origins = [4, 11, 18, 25, 31]
const joints = source.skeleton.bones

test('the shipped sculpt has adult finger proportions and real width through the shafts', () => {
  const positions = source.geometry.getAttribute('position')
  const indices = source.geometry.getAttribute('skinIndex')
  for (const [i, k] of origins.entries()) {
    let length = 0
    for (let j = k; j < k + 3; j++) length += joints[j].position.distanceTo(joints[j + 1].position)
    assert.ok(length >= 0.065 && length <= 0.095, `digit ${i} has implausible length: ${length}`)
    if (i === 4) continue
    const mid = (joints[k].position.y + joints[k + 1].position.y) / 2
    const section = []
    for (let j = 0; j < positions.count; j++) {
      if (indices.getX(j) === k && Math.abs(positions.getY(j) - mid) < 0.002) section.push(positions.getX(j))
    }
    const width = Math.max(...section) - Math.min(...section)
    assert.ok(width > 0.017 && width < 0.025, `digit ${i} narrowed or swelled to ${width}`)
  }
})

test('the folded cuffs stay hollow and follow the skin underneath both moving wrists', () => {
  const sim = new Climb(rock, new Belay(rock.height, station))
  const hands = [-1, 1].map((side) => new Hand(side, source, rock.height))
  const cuffs = new Cuffs(new Group())
  const { points, rows, stride, size } = cuffs.cloth
  const row = (v: number) => rows.findIndex((r) => r[0] === v)
  const skin = source.geometry.getAttribute('position')
  let nearest = Infinity,
    farthest = 0
  for (let frame = 0; frame < 120; frame++) {
    if (frame === 12) {
      sim.lift(0)
      sim.aim(0, rock.contact(-0.22, 1.52, false))
    }
    if (frame === 42) sim.place(0)
    if (frame === 72) sim.letGo()
    sim.tick()
    sim.tick()
    for (const [i, h] of hands.entries()) {
      const c = sim.pose.limbs[i]
      h.update(c, frame ? 1 / 60 : 0)
      const axis = c.end.clone().sub(c.bend).normalize()
      assert.ok(Math.abs(h.forearmX.dot(axis)) < 1e-6)
      cuffs.fit(i, c, h.forearmX)
      const point = (v: number, j: number) =>
        new Vector3().fromBufferAttribute(points, i * size + row(v) * stride + j).sub(c.end)
      for (let j = 0; j < stride; j += 11) {
        const lip = point(0, j),
          outer = point(-0.004, j),
          inner = point(0.004, j)
        const distance = -lip.dot(axis)
        nearest = Math.min(nearest, distance)
        farthest = Math.max(farthest, distance)
        assert.ok(lip.dot(axis) > inner.dot(axis) && lip.dot(axis) > outer.dot(axis))
        assert.ok(outer.projectOnPlane(axis).length() > inner.projectOnPlane(axis).length() + 0.003)
        assert.ok(inner.length() > 0.023, 'fabric capped across the wrist')
      }
      if (frame % 12) continue
      h.mesh.updateMatrixWorld(true)
      const p = new Vector3()
      let overlap = 0
      for (let k = 0; k < skin.count; k++)
        if (skin.getY(k) < -0.07) {
          h.mesh.getVertexPosition(k, p).applyMatrix4(h.mesh.matrixWorld).sub(c.end)
          overlap = Math.max(overlap, -p.dot(axis) + point(0, 0).dot(axis))
        }
      assert.ok(overlap > 0.024, 'cuff pulled past the edge of the forearm')
    }
  }
  assert.ok(nearest > 0.032 && farthest < 0.078 && farthest - nearest > 0.012)
})

test('after a reach into open air each shoulder rolls back, the wrist follows the forearm and the hand can reach again', () => {
  for (const i of [0, 1] as const) {
    const sim = new Climb(rock, new Belay(rock.height, station))
    const steering = new Steering(sim),
      p = sim.pose,
      side = i ? 1 : -1
    const hand = new Hand(side, source, rock.height),
      arm = p.limbs[i],
      leg = p.limbs[i + 2]
    const thigh = new Line3(leg.root, leg.bend),
      near = new Vector3()
    const shoulder = () => arm.root.clone().sub(p.chest).applyQuaternion(p.chestQ.clone().invert())
    const run = (ticks: number) => {
      for (let k = 0; k < ticks; k++) {
        sim.tick()
        if (k % 2) hand.update(arm, 1 / 60)
      }
    }
    run(100)
    steering.select(2)
    steering.point(rock.contact(-0.4, 0.47, true))
    run(60)
    assert.ok(steering.grip())
    run(124)
    const original = sim.supports[i].patch!
    steering.select(i)
    steering.point(rock.contact(0.198, 1.66, false))
    run(60)
    const raised = shoulder(),
      prev = arm.tip.clone()
    steering.point(null)
    assert.equal(steering.grip(), false)
    sim.place(i)
    for (let frame = 0; frame < 105; frame++) {
      run(2)
      assert.ok(prev.distanceTo(arm.tip) < 0.085, 'hand jumped during the release')
      prev.copy(arm.tip)
      for (const point of [arm.bend, arm.end, arm.tip]) {
        assert.ok(
          point.distanceTo(thigh.closestPointToPoint(point, true, near)) > 0.128,
          'arm crossed the thigh',
        )
      }
    }
    const lowered = shoulder()
    assert.ok(!arm.contact && arm.load === 0)
    assert.ok(
      raised.y - lowered.y > 0.035 && lowered.z - raised.z > 0.03,
      'arm pivot stayed fixed in the chest',
    )
    assert.ok(arm.root.y - arm.bend.y > 0.25 && arm.bend.y - arm.end.y > 0.23)
    const forearm = arm.end.clone().sub(arm.bend)
    const palm = new Vector3(0, 1, 0).applyQuaternion(hand.mesh.quaternion)
    const back = new Vector3(0, 0, 1).applyQuaternion(hand.mesh.quaternion)
    assert.ok(forearm.angleTo(palm) < 0.16 && side * back.x > 0.75, 'wrist kinked or palm faced the wall')
    const bones = hand.mesh.skeleton.bones
    const curl = (k: number) =>
      bones[k + 1].position
        .clone()
        .sub(bones[k].position)
        .angleTo(bones[k + 2].position.clone().sub(bones[k + 1].position))
    assert.ok(curl(4) > 0.4 && curl(25) > curl(4) + 0.1, 'fingers failed to relax')
    steering.select(i)
    steering.point(original)
    run(60)
    assert.ok(steering.grip())
    run(90)
    assert.ok(arm.contact && arm.tip.equals(original.point) && sim.falls === 0)
  }
})

test('a one-bar friction grip keeps the palm down and fingers spread instead of crimping smooth granite', () => {
  for (const [i, x, y] of [
    [0, 0.198, 1.66],
    [1, 0.38, 1.53],
  ] as const) {
    const climb = new Climb(rock, new Belay(rock.height, station))
    const arm = climb.pose.limbs[i]
    const hand = new Hand(i ? 1 : -1, source, rock.height)
    const target = rock.contact(x, y, false)
    for (let frame = 0; frame < 140; frame++) {
      if (frame === 48) {
        climb.lift(i)
        climb.aim(i, target)
      }
      if (frame === 72) climb.place(i)
      climb.tick()
      climb.tick()
      hand.update(arm, frame ? 1 / 60 : 0, climb.time)
    }
    assert.ok(arm.tip.equals(target.point) && arm.contact && arm.grip === 'smear' && !arm.hang)
    const bones = hand.mesh.skeleton.bones
    const bends = origins.slice(0, 4).map((k) => {
      const first = bones[k + 1].position.clone().sub(bones[k].position)
      return first.angleTo(bones[k + 2].position.clone().sub(bones[k + 1].position))
    })
    const gap = (v: Vector3) => v.z - rock.height(v.x, v.y)
    const pads = hand.pads.slice(0, 4).map(gap)
    const spread = hand.pads[0].distanceTo(hand.pads[3])
    const wrist = gap(arm.end)
    const state = JSON.stringify({ i, wrist, bends, spread, pads })
    assert.ok(wrist > 0.024 && wrist < 0.052, state)
    assert.ok(Math.max(...bends) < 0.52 && spread > 0.066, state)
    assert.ok(pads.filter((d) => d > 0 && d < 0.018).length >= 3, state)
    const planted = hand.pads.map((pad) => pad.clone())
    arm.hang = 0.0001
    for (let k = 0; k < 30; k++) hand.update(arm, 1 / 60)
    assert.ok(
      hand.pads.every((pad, j) => pad.distanceTo(planted[j]) < 0.002),
      'interpolated palm curled',
    )
  }
})

test('skinned hands reach real rock without lengthening, including through the release and catch', () => {
  const sim = new Climb(rock, new Belay(rock.height, station))
  const hands = [-1, 1].map((side) => new Hand(side, source, rock.height))
  const wall = new MeshBVH(rock.slab, { indirect: true })
  const point = new Vector3()
  let drift = 0,
    gap = 0,
    penetration = 0,
    jump = 0
  const rotations = hands.map((h) => h.mesh.skeleton.bones.map((b) => b.quaternion.clone()))
  function run(frames: number, reset = false) {
    for (let frame = 0; frame < frames; frame++) {
      sim.tick()
      sim.tick()
      for (const [i, hand] of hands.entries()) {
        const c = sim.pose.limbs[i],
          mesh = hand.mesh
        hand.update(c, reset && frame === 0 ? 0 : 1 / 60)
        const bones = mesh.skeleton.bones
        for (const start of origins)
          for (let k = start; k < start + 3; k++) {
            const expected = joints[k].position.distanceTo(joints[k + 1].position)
            const actual = bones[k].position.distanceTo(bones[k + 1].position)
            drift = Math.max(drift, Math.abs(actual - expected))
            if (!reset || frame !== 0) jump = Math.max(jump, rotations[i][k].angleTo(bones[k].quaternion))
            rotations[i][k].copy(bones[k].quaternion)
          }
        if (!c.contact || frame !== frames - 1) continue

        mesh.updateMatrixWorld(true)
        let closest = Infinity
        for (let j = 0; j < mesh.geometry.getAttribute('position').count; j++) {
          mesh.getVertexPosition(j, point).applyMatrix4(mesh.matrixWorld)
          closest = Math.min(closest, point.distanceTo(c.tip))
          if (rock.height(point.x, point.y) - point.z > penetration) {
            const hit = wall.closestPointToPoint(point)!
            penetration = Math.max(penetration, hit.distance)
          }
        }
        gap = Math.max(gap, closest)
      }
    }
  }
  run(60, true)
  for (const [limb, x, y] of moves) {
    sim.lift(limb)
    sim.aim(limb, rock.contact(x, y, limb >= 2))
    run(30)
    sim.place(limb)
    run(40)
  }
  assert.ok(sim.clipPiton())
  run(45)
  assert.equal(sim.status, 'sent')
  sim.reset()
  run(45, true)
  sim.letGo()
  run(140)
  assert.equal(sim.status, 'caught')
  assert.ok(drift < 1e-7, `phalanges stretched by ${drift}m`)
  assert.ok(jump < 0.23, `finger jumped ${jump} radians in 1/60 s`)
  assert.ok(gap < 0.015, `closest skin was ${gap}m from the selected patch`)
  assert.ok(penetration < 0.006, `settled skin clipped ${penetration}m through rock`)
})

test('finger adjustments on the starting holds are brief, independent and separated by stillness', () => {
  const sim = new Climb(rock, new Belay(rock.height, station))
  for (let n = 0; n < 240; n++) sim.tick()
  const gestures: number[][] = []
  for (const i of [0, 1]) {
    const hand = new Hand(i ? 1 : -1, source, rock.height)
    const arm = sim.pose.limbs[i]
    hand.update(arm, 0)
    const still = hand.pads.map((v) => v.clone())
    const starts: number[] = []
    let active = 0,
      last = -60
    for (let frame = 1; frame <= 1200; frame++) {
      hand.update(arm, 1 / 60, frame / 60)
      const moved = hand.pads.filter((v, j) => v.distanceTo(still[j]) > 0.0005)
      assert.ok(moved.length <= 1, 'several fingers lifted at once')
      if (!moved.length) continue
      if (frame - last > 30) starts.push(frame)
      last = frame
      active++
    }
    assert.ok(starts.length >= 2 && active < 160, JSON.stringify({ load: arm.load, starts, active }))
    gestures.push(starts)
  }
  assert.notEqual(gestures[0][0], gestures[1][0])
})

test('a cam raised clear of the rock stays pinched between the thumb and curled fingers', () => {
  const belay = new Belay(rock.height, station)
  const sim = new Climb(rock, belay)
  const gear = new Protection(sim, belay)
  const hand = new Hand(1, source, () => -1)
  const chain = sim.pose.limbs[1]
  for (let n = 0; n < 150; n++) sim.tick()
  assert.ok(gear.act('place', 1).ok)
  for (let n = 0; n < 150; n++) {
    sim.tick()
    hand.update(chain, 1 / 120, sim.time)
  }
  assert.equal(chain.cam, 0)
  const pinch = hand.pads[4].distanceTo(hand.pads[0])
  const widths = hand.pads.slice(1, 4).map((v, i) => v.distanceTo(hand.pads[i]))
  const metrics = JSON.stringify({ pinch, widths, pads: hand.pads })
  assert.ok(pinch > 0.012 && pinch < 0.045, metrics)
  assert.ok(
    widths.every((w) => w > 0.013 && w < 0.034),
    metrics,
  )
})

test('steady loaded grip occasionally readjusts outer digits and cam carry closes into a pinch', () => {
  const hand = new Hand(1, source, rock.height)
  const sim = new Climb(rock, new Belay(rock.height, station))
  const chain = sim.pose.limbs[1]
  chain.cam = null
  chain.strain = 0
  chain.contact = true
  chain.grip = 'ledge'
  chain.hang = 0
  chain.load = 540

  let time = 0
  for (let frame = 0; frame < 90; frame++) {
    time += 1 / 60
    hand.update(chain, frame ? 1 / 60 : 0, time)
  }

  const middle = hand.pads[1].clone()
  let middleDrift = 0
  const outerDrift = [0, 0, 0]
  const baseline = [hand.pads[0].clone(), hand.pads[2].clone(), hand.pads[3].clone()]
  for (let frame = 0; frame < 540; frame++) {
    time += 1 / 60
    hand.update(chain, 1 / 60, time)
    middleDrift = Math.max(middleDrift, hand.pads[1].distanceTo(middle))
    outerDrift[0] = Math.max(outerDrift[0], hand.pads[0].distanceTo(baseline[0]))
    outerDrift[1] = Math.max(outerDrift[1], hand.pads[2].distanceTo(baseline[1]))
    outerDrift[2] = Math.max(outerDrift[2], hand.pads[3].distanceTo(baseline[2]))
  }
  const readjustment = Math.max(...outerDrift)
  assert.ok(
    readjustment > 0.0015 && readjustment < 0.012,
    `outer digits did not readjust naturally: ${readjustment}`,
  )
  assert.ok(middleDrift < readjustment * 0.7, `middle finger drifted with readjustment: ${middleDrift}`)

  const curl = (k: number) =>
    hand.mesh.skeleton.bones[k + 1].position
      .clone()
      .sub(hand.mesh.skeleton.bones[k].position)
      .angleTo(hand.mesh.skeleton.bones[k + 2].position.clone().sub(hand.mesh.skeleton.bones[k + 1].position))

  chain.contact = false
  chain.hang = 1
  chain.cam = null
  for (let frame = 0; frame < 60; frame++) {
    time += 1 / 60
    hand.update(chain, 1 / 60, time)
  }
  const openCurl = curl(4) + curl(11) + curl(18)
  const openPinch = hand.pads[4].distanceTo(hand.pads[0])

  chain.cam = 0
  for (let frame = 0; frame < 60; frame++) {
    time += 1 / 60
    hand.update(chain, 1 / 60, time)
  }
  const camCurl = curl(4) + curl(11) + curl(18)
  const camPinch = hand.pads[4].distanceTo(hand.pads[0])

  assert.ok(camCurl > openCurl + 0.25, `cam hold did not close the fingers enough: ${camCurl - openCurl}`)
  assert.ok(camPinch < openPinch - 0.008, `cam hold did not form a pinch: ${openPinch - camPinch}`)
})
