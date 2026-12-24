import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { DoubleSide, Group, Matrix4, Mesh, MeshStandardMaterial, Ray, SkinnedMesh, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshBVH } from 'three-mesh-bvh'
import { copperRift, rock, station, stationFor } from '../../../../tests/granite'
import { Pose } from '../../../core/rig'
import { Climb } from '../../climbing'
import { Belay } from '../../rope'
import { Alpinist, LimbOutline, Wardrobe, type Character } from '../index'

const bytes = await readFile(new URL('../../../../public/hand/climber.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
const hand = model.scene.getObjectByName('Hand')
assert.ok(hand instanceof SkinnedMesh)

const faces = { man: 'Skull, eyes, ears and stubble', woman: 'Skull, eyes and ears' }
const hairs = { man: 'Nape and sideburns', woman: 'Swept-back hair and ponytail' }

function mesh(group: Group, name: string) {
  const part = group.getObjectByName(name)
  assert.ok(part instanceof Mesh && part.material instanceof MeshStandardMaterial, name)
  return part
}

function drawn({ geometry }: Mesh) {
  return Math.min(geometry.index!.count, geometry.drawRange.count) / 3
}

function cost(group: Group) {
  let draws = 0
  let triangles = 0
  group.traverseVisible((part) => {
    if (!(part instanceof Mesh)) return
    const passes = part.castShadow ? 2 : 1
    draws += passes
    triangles += passes * drawn(part)
  })
  return { draws, triangles }
}

function look(group: Group) {
  const state: unknown[] = []
  group.traverse((part) => {
    if (!(part instanceof Mesh && part.material instanceof MeshStandardMaterial)) return
    const { map, bumpMap, normalMap, normalMapType, roughnessMap, aoMap, roughness, onBeforeCompile } =
      part.material
    state.push(part.name, part.visible, part.geometry, drawn(part), part.onBeforeShadow, part.onAfterShadow)
    state.push(map, bumpMap, normalMap, normalMapType, roughnessMap, aoMap, roughness, onBeforeCompile)
  })
  return state
}

function unchanged(now: unknown[], before: unknown[]) {
  return now.length === before.length && now.every((value, i) => Object.is(value, before[i]))
}

function throat({ geometry }: Mesh) {
  const { position } = geometry.attributes
  let half = 0
  for (let i = 0; i < position.count; i++) {
    if (position.getY(i) > 60 && position.getY(i) < 125) half = Math.max(half, position.getX(i))
  }
  return 2 * half
}

function checkCovered(face: Mesh, hair: Mesh[]) {
  const layers = hair.map((part) => new MeshBVH(part.geometry, { indirect: true }))
  const { position } = face.geometry.attributes
  const middle = new Vector3(0, 18, 8)
  const ray = new Ray()
  let checked = 0
  for (let i = 0; i < position.count; i++) {
    ray.origin.fromBufferAttribute(position, i)
    if (ray.origin.y < 45 || ray.origin.z < -35) continue
    ray.direction.subVectors(ray.origin, middle).normalize()
    const depth = Math.min(
      ...layers.map((layer) => layer.raycastFirst(ray, DoubleSide)?.distance ?? Infinity),
    )
    assert.ok(depth > 0.5 && depth < 27, `hair ${depth} mm above the scalp at ${ray.origin.toArray()}`)
    checked++
  }
  assert.ok(checked > 150)
}

test('switching a masked climber preserves the helmet, grips and partner and restores the original head', () => {
  const game = new Climb(rock, new Belay(rock.height, station))
  const climber = new Alpinist(rock.height, hand)
  const partner = new Alpinist(rock.height, hand)
  const outline = new LimbOutline(climber.group, new Wardrobe(), new Group())
  const fit = (character: Character, eyes = false) => {
    climber.setCharacter(character)
    climber.update(game.pose, game.time, 0, eyes)
  }
  for (let i = 0; i < 100; i++) game.tick()
  partner.update(game.pose, game.time, 0, false)
  const skull = climber.group.getObjectByName('Head')
  assert.ok(skull instanceof Group)
  const shell = mesh(skull, 'Vented orange polycarbonate shell')
  const neck = mesh(climber.group, 'Neck')
  const face = mesh(skull, faces.man).geometry
  const original = cost(skull)
  outline.show(1, 0)
  outline.show(1, 0.2)
  const before = look(climber.group)
  fit('woman')
  const ponytail = mesh(skull, hairs.woman)
  const portrait = mesh(skull, faces.woman)
  assert.notDeepEqual(portrait.geometry.attributes.position.array, face.attributes.position.array)
  assert.notEqual(portrait.material.map, null)
  assert.ok(ponytail.visible && ponytail.material.opacity < 1 && portrait.material.opacity < 1)
  assert.ok(throat(neck) < throat(mesh(partner.group, 'Neck')) - 8)
  assert.ok(climber.pads.every((pad, i) => pad.equals(partner.pads[i])))
  assert.equal(mesh(partner.group, faces.man).material.opacity, 1)
  assert.equal(mesh(partner.group, faces.man).material.map, null)
  assert.equal(mesh(skull, shell.name), shell)
  const extra = cost(skull)
  assert.equal(extra.draws, original.draws)
  assert.ok(extra.triangles <= original.triangles + 8000, `${extra.triangles} vs ${original.triangles}`)
  const hair = ponytail.geometry
  const faceFit = portrait.geometry
  fit('woman', true)
  assert.ok(!skull.visible && !neck.visible)
  assert.equal(climber.group.children.filter((m) => m instanceof SkinnedMesh && m.visible).length, 2)
  fit('man')
  assert.ok(skull.visible && neck.visible && !skull.getObjectByName(hairs.woman))
  assert.ok(unchanged(look(climber.group), before))
  assert.deepEqual(cost(skull), original)
  fit('woman')
  outline.show(0, 0.2)
  assert.equal(mesh(skull, hairs.woman).geometry, hair)
  assert.equal(mesh(skull, faces.woman).geometry, faceFit)
  assert.equal(ponytail.material.opacity, 1)
})

test('two women share one face but each moves her own hair in place', () => {
  const game = new Climb(rock, new Belay(rock.height, station))
  const pair = [new Alpinist(rock.height, hand), new Alpinist(rock.height, hand)]
  for (const climber of pair) climber.setCharacter('woman')
  const [mine, hers] = pair.map((climber) => mesh(climber.group, hairs.woman).geometry)
  assert.equal(mesh(pair[0].group, faces.woman).geometry, mesh(pair[1].group, faces.woman).geometry)
  assert.equal(mine.index, hers.index)
  for (const climber of pair) climber.update(game.pose, game.time, 0, false)
  const { position, normal } = mine.attributes
  const buffers = [position.array, normal.array]
  const still = hers.attributes.position.array.slice()
  assert.deepEqual(position.array, still)
  for (let i = 0; i < 40; i++) {
    game.pose.head.x += 0.004
    pair[0].update(game.pose, game.time, 1 / 60, false)
  }
  assert.notDeepEqual(position.array, still)
  assert.deepEqual(hers.attributes.position.array, still)
  assert.ok(position.array === buffers[0] && normal.array === buffers[1])
  assert.deepEqual([mine.attributes.position, mine.attributes.normal], [position, normal])
})

test('both characters can remove the complete helmet, showing hair over the whole scalp without changing eye view', () => {
  const game = new Climb(rock, new Belay(rock.height, station))
  const climber = new Alpinist(rock.height, hand)
  const partner = new Alpinist(rock.height, hand)
  const skull = climber.group.getObjectByName('Head')
  assert.ok(skull instanceof Group)
  const parts = [
    'Vented orange polycarbonate shell',
    'EPS liner and chin webbing',
    'Ratchet, keepers and rivets',
  ]
  const helmet = parts.map((name) => mesh(skull, name))
  const original = cost(skull)
  assert.ok(helmet.every((part) => part.visible))
  const visible = (name: string) => {
    const part = mesh(skull, name)
    let found = false
    skull.traverseVisible((object) => {
      if (object === part) found = true
    })
    return found
  }
  climber.setHelmet(false)
  const short = mesh(skull, 'Short crown')
  assert.ok(visible(short.name))
  assert.ok(helmet.every((part) => !visible(part.name) && mesh(partner.group, part.name).visible))
  const bare = cost(skull)
  assert.ok(bare.draws <= original.draws && bare.triangles <= original.triangles)
  checkCovered(mesh(skull, faces.man), [short])
  climber.setCharacter('woman')
  const swept = mesh(skull, hairs.woman)
  const open = drawn(swept)
  assert.ok(visible(swept.name) && !visible(short.name))
  assert.ok(helmet.every((part) => !visible(part.name)))
  assert.ok(cost(skull).draws < original.draws)
  climber.update(game.pose, game.time, 0, false)
  checkCovered(mesh(skull, faces.woman), [swept])
  climber.update(game.pose, game.time, 0, true)
  assert.ok(!visible(swept.name))
  climber.setHelmet(true)
  climber.update(game.pose, game.time, 0, false)
  assert.ok(visible(swept.name) && helmet.every((part) => visible(part.name)))
  assert.ok(drawn(swept) < open - 1000, 'hair hidden by the shell is still drawn')
  climber.setHelmet(false)
  assert.equal(drawn(swept), open)
  climber.setCharacter('man')
  climber.setHelmet(false)
  assert.equal(mesh(skull, short.name), short)
  assert.deepEqual(cost(skull), bare)
  climber.setHelmet(true)
  assert.deepEqual(cost(skull), original)
})

test('a low ponytail stays rooted below the helmet and drapes down the back during a head turn', () => {
  const game = new Climb(rock, new Belay(rock.height, station))
  const climber = new Alpinist(rock.height, hand)
  climber.setCharacter('woman')
  const ponytail = mesh(climber.group, hairs.woman)
  const hair = ponytail.geometry.attributes.position
  for (let i = 0; i < 140; i++) {
    if (i === 50) {
      game.lift(0)
      game.aim(0, rock.contact(-0.54, 1.41, false))
    }
    game.tick()
    if (i % 2) continue
    const p = game.pose
    climber.update(p, game.time, 1 / 60, false)
    climber.group.updateMatrixWorld(true)
    const root = new Vector3(0, -0.063, 0.083).applyQuaternion(p.headQ).add(p.head)
    const local = p.chestQ.clone().invert()
    const sample = new Vector3()
    let gap = Infinity
    let lowest = Infinity
    for (let k = 0; k < hair.count; k++) {
      sample.fromBufferAttribute(hair, k).applyMatrix4(ponytail.matrixWorld)
      gap = Math.min(gap, sample.distanceTo(root))
      sample.sub(p.chest).applyQuaternion(local)
      lowest = Math.min(lowest, sample.y)
      if (sample.y < 0.03) assert.ok(sample.z > 0.11, 'ponytail buried in the knit')
    }
    assert.ok(gap < 0.022, `floating ponytail: ${gap}`)
    assert.ok(lowest > -0.25 && lowest < -0.055, `ponytail end: ${lowest} on frame ${i}`)
  }
})

test('the free ends lag a lateral step, swing under gravity, settle and reset after eye view', () => {
  const p = new Pose()
  p.head.set(0, 0.248, -0.042)
  const climber = new Alpinist(rock.height, hand)
  climber.setCharacter('woman')
  const hair = mesh(climber.group, hairs.woman).geometry.attributes.position
  const ends: number[] = []
  const step = (dt = 1 / 60) => {
    climber.setCharacter('woman')
    climber.update(p, 0, dt, false)
    if (!ends.length) {
      const heights = Array.from({ length: hair.count }, (_, i) => hair.getY(i))
      const lowest = Math.min(...heights)
      for (const [i, y] of heights.entries()) if (y < lowest + 20) ends.push(i)
    }
    const tip = new Vector3()
    for (const i of ends) tip.add(new Vector3().fromBufferAttribute(hair, i))
    return tip.divideScalar(ends.length)
  }
  const start = step(0)
  for (let i = 0; i < 90; i++) step()
  const rest = step()
  p.chest.x = p.head.x = 0.065
  const lag = step()
  assert.ok(rest.x - lag.x > 28)
  let swing = 0
  let lift = 0
  for (let i = 0; i < 90; i++) {
    const tip = step()
    swing = Math.max(swing, tip.x - rest.x)
    lift = Math.max(lift, tip.y - rest.y)
  }
  assert.ok(swing > 3 && swing < 60, `swing: ${swing}`)
  assert.ok(lift < 120, `the tail whips upwards: ${lift}`)
  assert.ok(step().distanceTo(rest) < 3)
  climber.update(p, 0, 1 / 60, true)
  p.chest.x = p.head.x = 3
  assert.ok(step().distanceTo(start) < 0.1)
})

test('the ponytail clears the shell and Alpine knit through a Copper Rift fall and catch', () => {
  const wall = copperRift()
  const game = new Climb(wall, new Belay(wall.height, stationFor(wall)))
  const climber = new Alpinist(wall.height, hand)
  const kit = new Wardrobe()
  kit.wear({ top: 'alpine', trousers: 'indigo' })
  kit.setCharacter('woman')
  climber.setCharacter('woman')
  const ponytail = mesh(climber.group, hairs.woman)
  const sweater = mesh(kit.group, 'Fir • stranded wool')
  const helmet = mesh(climber.group, 'Vented orange polycarbonate shell')
  climber.update(game.pose, game.time, 0, false)
  kit.update(game.pose, game.time, climber.forearmAxes)
  const shell = new MeshBVH(helmet.geometry, { indirect: true })
  const hair = new MeshBVH(ponytail.geometry, { indirect: true })
  const wool = new MeshBVH(sweater.geometry, { indirect: true })
  const identity = new Matrix4()
  const overlap = (part: MeshBVH, matrix: Matrix4) =>
    part.bvhcast(hair, matrix, { intersectsTriangles: (a, b) => a.intersectsTriangle(b) })
  for (let frame = 0; frame < 180; frame++) {
    if (frame === 50) game.letGo()
    game.tick()
    game.tick()
    climber.update(game.pose, game.time, 1 / 60, false)
    if (frame % 6) continue
    kit.update(game.pose, game.time, climber.forearmAxes)
    climber.group.updateMatrixWorld(true)
    hair.refit()
    wool.refit()
    assert.ok(!overlap(shell, identity), `helmet at ${frame}`)
    assert.ok(!overlap(wool, ponytail.matrixWorld), `jumper at ${frame}`)
  }
  assert.equal(game.status, 'caught')
})

test('the fitted cut changes the silhouette without moving the harness, cuffs, Alpine band or shoes', () => {
  const pose = new Pose()
  pose.chest.set(0, 0.425, 0)
  pose.neck.set(0, 0.548, -0.018)
  for (const i of [0, 1]) {
    const side = i ? 1 : -1
    const arm = pose.limbs[i]
    arm.root.set(side * 0.183, 0.465, -0.005)
    arm.bend.set(side * 0.28, 0.6, -0.275)
    arm.end.set(side * 0.25, 0.815, -0.45)
    arm.tip.set(side * 0.26, 0.92, -0.5)
    pose.limbs[2 + i].tip.set(side * 0.31, -0.73, -0.4)
  }
  const kit = new Wardrobe(true)
  kit.wear({ top: 'alpine', trousers: 'lichen' })
  const axes = [new Vector3(-1, 0, 0), new Vector3(1, 0, 0)]
  const torso = mesh(kit.group, 'Madder • stranded wool')
  const wool = torso.material.map!
  const dye = wool.version
  const fit = () => kit.update(pose, 0, axes)
  fit()
  const original = torso.geometry.attributes.position.clone()
  const waist = (position: typeof original) => {
    let width = 0
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i)
      if (y > 0.21 && y < 0.26) width = Math.max(width, Math.abs(position.getX(i)))
      if (y < 0.12) assert.equal(position.getX(i), original.getX(i))
    }
    return width
  }
  const cuffs = mesh(kit.group, 'Turned wool cuffs').geometry.attributes.position
  const wrist = cuffs.clone()
  const shoes = [...kit.footwear]
  for (const character of ['woman', 'man', 'woman'] as const) {
    kit.setCharacter(character)
    kit.setCharacter(character)
    fit()
    const current = torso.geometry.attributes.position
    if (character === 'woman') assert.ok(waist(current) < waist(original) - 0.018)
    else assert.deepEqual(current.array, original.array)
    assert.equal(wool.version, dye)
    assert.deepEqual(cuffs.array, wrist.array)
    assert.ok(
      shoes.every((shoe, i) => kit.footwear[i] === shoe && shoe.position.equals(pose.limbs[i + 2].tip)),
    )
  }
})
