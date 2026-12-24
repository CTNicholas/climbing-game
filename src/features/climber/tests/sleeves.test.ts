import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Mesh, Vector3 } from 'three'
import { MeshBVH } from 'three-mesh-bvh'
import { rock, station } from '../../../../tests/granite'
import { Climb } from '../../climbing'
import { Belay } from '../../rope'
import { Wardrobe } from '../wardrobe'

type Edge = { course: number; from: Vector3; to: Vector3; normal: Vector3 }

function edges(panel: Mesh): Edge[] {
  const { position, uv, normal } = panel.geometry.attributes
  const triangles = panel.geometry.index!.array
  const count = position.count
  const open = new Set<number>()
  for (let k = 0; k < triangles.length; k += 3) {
    for (let j = 0; j < 3; j++) {
      const a = triangles[k + j],
        b = triangles[k + ((j + 1) % 3)]
      if (!open.delete(b * count + a)) open.add(a * count + b)
    }
  }
  return [...open].flatMap((key) => {
    const a = Math.floor(key / count)
    const b = key % count
    if (uv.getX(a) === uv.getX(b) && [0, 1].includes(uv.getX(a))) return []
    return [
      {
        course: uv.getY(a),
        from: new Vector3().fromBufferAttribute(position, a),
        to: new Vector3().fromBufferAttribute(position, b),
        normal: new Vector3().fromBufferAttribute(normal, a),
      },
    ]
  })
}

function checkSeams(kit: Wardrobe) {
  const body = kit.group.getObjectByName('Fir • stranded wool')
  const sleeves = kit.group.getObjectByName('Set-in sleeves')
  assert.ok(body instanceof Mesh && sleeves instanceof Mesh)
  const game = new Climb(rock, new Belay(rock.height, station))
  const axes = [new Vector3(-1, 0, 0), new Vector3(1, 0, 0)]
  for (let k = 0; k <= 360; k++) {
    if (k === 90) {
      game.lift(0)
      game.aim(0, rock.contact(-0.36, 1.7, false))
    }
    if (k === 160) {
      game.aim(0, null)
      game.place(0)
    }
    game.tick()
    if (k % 45) continue
    kit.update(game.pose, game.time, axes)
    const holes: Edge[] = edges(body).filter(({ course }) => course > 0 && course < 1)
    const caps: Edge[] = edges(sleeves).filter(({ course }) => course === 0)
    const length = [0, 0]
    assert.equal(holes.length, caps.length, 'a closed torso underneath the sleeve is not a seam')
    for (const { from, to, normal } of caps) {
      const match = holes.find((edge) => edge.from.equals(to) && edge.to.equals(from))
      assert.ok(match, `open seam at ${from.toArray()} on frame ${k}`)
      const distance = from.distanceTo(to)
      assert.ok(distance > 0.001 && distance < 0.028, `fabric stretched ${distance} m between stitches`)
      const seam = holes.find((edge) => edge.from.equals(from))!
      assert.ok(normal.angleTo(seam.normal) < 0.01)
      const left = from.distanceToSquared(game.pose.limbs[0].root)
      const right = from.distanceToSquared(game.pose.limbs[1].root)
      length[left < right ? 0 : 1] += distance
    }
    assert.ok(
      length.every((m) => m > 0.4 && m < 0.76),
      `armhole lengths ${length}`,
    )
  }
  assert.ok(game.pose.limbs[0].hang > 0.9)
}

function checkCoverage(kit: Wardrobe) {
  const skin = kit.group.getObjectByName('Arms')
  const body = kit.group.getObjectByName('Fir • stranded wool')
  const sleeves = kit.group.getObjectByName('Set-in sleeves')
  assert.ok(skin instanceof Mesh && body instanceof Mesh && sleeves instanceof Mesh)
  const game = new Climb(rock, new Belay(rock.height, station))
  const axes = [new Vector3(-1, 0, 0), new Vector3(1, 0, 0)]
  for (const start of ['lower-right', 'lower-left', 'middle-right', 'upper-left'] as const) {
    game.reset(false, start)
    for (let tick = 0; tick < 120; tick++) game.tick()
    kit.update(game.pose, game.time, axes)
    const arms = new MeshBVH(skin.geometry, { indirect: true })
    for (const panel of [sleeves, body]) {
      const cloth = new MeshBVH(panel.geometry, { indirect: true })
      const exposed = arms.bvhcast(cloth, new Matrix4(), {
        intersectsTriangles: (a, b) => a.intersectsTriangle(b),
      })
      assert.ok(!exposed, `${start}: bare skin on ${panel.name}`)
    }
  }
}

test('both sleeve caps are sewn edge for edge into open armholes through a reach and a dropped arm', () => {
  checkSeams(new Wardrobe())
})

test('raised shoulders leave no bare patches through the jumper or sleeve caps', () => {
  checkCoverage(new Wardrobe())
})

test('the fitted Alpine knit stays closed at the shoulders and covers both arms through bent elbows', () => {
  const kit = new Wardrobe()
  kit.setCharacter('woman')
  kit.wear({ top: 'alpine', trousers: 'indigo' })
  checkSeams(kit)
  checkCoverage(kit)
})
