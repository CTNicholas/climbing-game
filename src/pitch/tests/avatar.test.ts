import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Mesh, SkinnedMesh, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { rock, station } from '../../../tests/granite'
import { Alpinist, Wardrobe, type Character } from '../../features/climber'
import { Climb } from '../../features/climbing'
import { Belay } from '../../features/rope'
import { Avatar } from '../avatar'

const bytes = await readFile(new URL('../../../public/hand/climber.glb', import.meta.url))
const model = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
const hand = model.scene.getObjectByName('Hand')
assert.ok(hand instanceof SkinnedMesh)

function shape(group: Object3D) {
  const hash = createHash('sha256')
  group.updateMatrixWorld(true)
  group.traverseVisible((part) => {
    if (!(part instanceof Mesh)) return
    hash.update(part.geometry.attributes.position.array)
    hash.update(Float64Array.from(part.matrixWorld.elements))
  })
  return hash.digest('hex')
}

test('each avatar shows its own character, body and clothes together, on the very frame it changes', () => {
  const { pose, time } = new Climb(rock, new Belay(rock.height, station))
  const look = (...history: Character[]) => {
    const climber = new Alpinist(rock.height, hand)
    const clothes = new Wardrobe()
    for (const character of history) {
      climber.setCharacter(character)
      clothes.setCharacter(character)
      climber.update(pose, time, 0, false)
      clothes.update(pose, time, climber.forearmAxes)
    }
    return { body: shape(climber.group), clothes: shape(clothes.group) }
  }
  const { name } = new Wardrobe().group
  const show = (avatar: Avatar, character?: Character) => {
    avatar.update(pose, [], time, 0, character)
    const clothes = avatar.group.getObjectByName(name)
    assert.ok(clothes)
    return { body: shape(avatar.climber.group), clothes: shape(clothes) }
  }
  const switched = look('man', 'woman')
  const unchanged = look('man', 'man')
  assert.notEqual(switched.body, unchanged.body)
  assert.notEqual(switched.clothes, unchanged.clothes)
  const host = new Avatar(rock.height, hand, false)
  const guest = new Avatar(rock.height, hand, true)
  assert.deepEqual(show(host, 'woman'), look('woman'))
  assert.deepEqual(show(guest), look('man'))
  assert.deepEqual([host.character, guest.character], ['woman', 'man'])
  assert.deepEqual(show(guest, 'woman'), switched)
  assert.deepEqual(show(host, 'man'), look('woman', 'man'))
  assert.deepEqual([host.character, guest.character], ['man', 'woman'])
  assert.deepEqual(show(guest, undefined), look('man', 'woman', 'man'))
  assert.equal(guest.character, 'man')
})

test('a saved character is on the avatar before its first frame so her materials can compile while loading', () => {
  const materials = (avatar: Avatar) => {
    const found = new Set<string>()
    avatar.group.traverse((part) => {
      if (!(part instanceof Mesh)) return
      for (const material of [part.material].flat()) found.add(material.customProgramCacheKey())
    })
    return found
  }
  const { pose, time } = new Climb(rock, new Belay(rock.height, station))
  const avatar = new Avatar(rock.height, hand, false)
  const man = materials(avatar)
  avatar.setCharacter('woman')
  const loaded = materials(avatar)
  assert.equal(avatar.character, 'woman')
  assert.ok([...loaded].some((key) => !man.has(key)))
  avatar.update(pose, [], time, 0, 'woman')
  assert.deepEqual(materials(avatar), loaded)
})
