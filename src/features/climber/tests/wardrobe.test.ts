import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DataTexture,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Raycaster,
  Vector3,
} from 'three'
import { Pose } from '../../../core/rig'
import { Wardrobe } from '../wardrobe'
import { Loft } from '../wardrobe/loft'

test('a hovering shoe rotates about its toe with the ankle instead of changing rubber thickness', () => {
  const kit = new Wardrobe()
  const pose = new Pose()
  const axes = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0)]
  const foot = pose.limbs[3]
  const mesh = kit.footwear[1]
  foot.contact = false
  foot.tip.set(0.27, 0.5, 0.32)
  const angle = new Vector3(1, 0, 0)
  const up = new Vector3(0, 1, 0)
  const fit = (pitch: number) => {
    foot.end.set(0, 0.074, 0.177).applyAxisAngle(angle, pitch).applyAxisAngle(up, -0.63).add(foot.tip)
    kit.update(pose, 0, axes)
    assert.ok(mesh.position.equals(foot.tip))
  }
  fit(0)
  const scale = mesh.scale.clone()
  for (const pitch of [-0.08, 0.08]) {
    fit(pitch)
    const sole = new Vector3(0, 0, -1).applyQuaternion(mesh.quaternion)
    assert.ok(Math.abs(sole.y - Math.sin(pitch)) < 0.001)
    assert.ok(mesh.scale.distanceTo(scale) < 0.001)
  }
})

test('a planted shoe stays on its toe and follows the ankle as the heel peels off before a step', () => {
  const kit = new Wardrobe()
  const pose = new Pose()
  const axes = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0)]
  const foot = pose.limbs[2]
  const mesh = kit.footwear[0]
  foot.contact = true
  foot.tip.set(-0.2, 0.4, 0.3)
  const across = new Vector3(1, 0, 0)
  const ankle = new Vector3()
  let scale: Vector3 | undefined
  for (const lift of [0, 0.3, 0.8]) {
    ankle.set(0, 0.074, 0.177).applyAxisAngle(across, -lift)
    foot.end.copy(ankle).add(foot.tip)
    kit.update(pose, 0, axes)
    scale ??= mesh.scale.clone()
    const heel = new Vector3(0, 0, 1).applyQuaternion(mesh.quaternion)
    assert.ok(mesh.position.equals(foot.tip))
    assert.ok(Math.abs(heel.y - Math.sin(lift)) < 0.001, `heel at ${heel.y} for a lift of ${lift}`)
    assert.ok(mesh.scale.distanceTo(scale) < 0.001)
  }
})

test('a breath moves the front of the knit a few millimetres without inflating the back', () => {
  const kit = new Wardrobe()
  const torso = kit.group.getObjectByName('Fir • stranded wool')
  assert.ok(torso instanceof Mesh)
  const pose = new Pose()
  pose.chest.set(0, 0.425, 0)
  pose.neck.set(0, 0.548, -0.018)
  const axes = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0)]
  const sample = (breath: number) => {
    pose.breath = breath
    kit.update(pose, 0, axes)
    return torso.geometry.getAttribute('position').clone()
  }
  const empty = sample(-1),
    full = sample(1)
  let front = 0,
    back = 0
  for (let i = 0; i < empty.count; i++) {
    const change = Math.abs(empty.getZ(i) - full.getZ(i))
    if (empty.getZ(i) < 0) front = Math.max(front, change)
    if (empty.getZ(i) > 0.055) back = Math.max(back, change)
  }
  assert.ok(front > 0.001 && front < 0.0038 && back < 0.0001, JSON.stringify({ front, back }))
})

test('the two climbers wear distinct wool across the body, sleeves and cuffs without changing the knit', () => {
  const kits = [new Wardrobe(), new Wardrobe(true)]
  const wool = kits.map(({ group }) =>
    group.children.flatMap((m) => {
      if (!(m instanceof Mesh) || !(m.material instanceof MeshPhysicalMaterial) || !m.material.normalMap)
        return []
      const { map, normalMap } = m.material
      assert.ok(map instanceof DataTexture && normalMap instanceof DataTexture)
      return [{ geometry: m.geometry, map, normalMap }]
    }),
  )
  assert.equal(wool[0].length, 3)
  assert.equal(wool[1].length, 3)
  for (const [i, a] of wool[0].entries()) {
    const b = wool[1][i]
    const green = a.map.image.data
    const red = b.map.image.data
    assert.ok(green && red)
    assert.ok(green[1] > green[0] && red[0] > red[1])
    assert.deepEqual(a.normalMap.image.data, b.normalMap.image.data)
    assert.equal(a.geometry.getAttribute('position').count, b.geometry.getAttribute('position').count)
  }
})

function cloth(kit: Wardrobe, name: string) {
  const panel = kit.group.getObjectByName(name)
  assert.ok(panel instanceof Mesh && panel.material instanceof MeshStandardMaterial)
  assert.ok(panel.material.map instanceof DataTexture)
  return panel.material.map
}

function swatch(map: DataTexture, start: number, end: number) {
  const { data, width, height } = map.image
  assert.ok(data)
  const rgb = [0, 0, 0]
  let samples = 0
  for (let y = Math.floor(height * start); y < height * end; y += 2) {
    for (let x = 1; x < width; x += 3) {
      const i = (x + width * y) * 4
      for (let channel = 0; channel < 3; channel++) rgb[channel] += data[i + channel]
      samples++
    }
  }
  return rgb.map((value) => value / samples)
}

function plainShoulder(body: DataTexture, sleeve: DataTexture) {
  const cap = swatch(sleeve, 0.03, 0.21)
  for (let v = 0.55; v < 0.88; v += 0.02) {
    const shoulder = swatch(body, v, v + 0.02)
    assert.ok(
      shoulder.every((channel, i) => Math.abs(channel - cap[i]) < 10),
      `abrupt shoulder join at ${v}: ${shoulder} against ${cap}`,
    )
  }
}

test('the whole shoulder matches the sleeve even where the raised arm crosses the back', () => {
  for (const guest of [false, true]) {
    const kit = new Wardrobe(guest)
    const torso = cloth(kit, guest ? 'Madder • stranded wool' : 'Fir • stranded wool')
    plainShoulder(torso, cloth(kit, 'Set-in sleeves'))
  }
})

test('light rolls across the upper back into either sleeve as the elbows lift and lower', () => {
  const kit = new Wardrobe()
  const body = kit.group.getObjectByName('Fir • stranded wool')!
  const sleeves = kit.group.getObjectByName('Set-in sleeves')!
  const pose = new Pose()
  pose.chest.set(0, 0.425, 0)
  pose.neck.set(0, 0.55, -0.018)
  const ray = new Raycaster()
  for (const high of [false, true]) {
    for (const i of [0, 1]) {
      const side = i ? 1 : -1
      const arm = pose.limbs[i]
      arm.root.set(side * (high ? 0.163 : 0.179), high ? 0.504 : 0.452, high ? -0.051 : -0.038)
      arm.bend.set(side * 0.185, high ? 0.602 : 0.268, high ? -0.345 : -0.288)
      arm.end.set(side * 0.18, high ? 0.815 : 0.492, -0.45)
      arm.tip.set(side * 0.19, arm.end.y + 0.12, -0.5)
    }
    kit.update(pose, 0, [new Vector3(-1, 0, 0), new Vector3(1, 0, 0)])
    for (const side of [-1, 1]) {
      for (const y of [0.47, high ? 0.49 : 0.41]) {
        const surface = (x: number) => {
          ray.ray.origin.set(x * side, y, 0.3)
          return ray.intersectObjects([body, sleeves])[0]
        }
        let inside = 0.12,
          outside = 0.21
        for (let i = 0; i < 7; i++) {
          const x = (inside + outside) / 2
          if (surface(x).object === body) inside = x
          else outside = x
        }
        const a = surface(inside),
          b = surface(outside)
        assert.ok(a.object === body && b.object === sleeves && a.point.distanceTo(b.point) < 0.006)
        const angle = a.normal!.angleTo(b.normal!)
        assert.ok(angle < 0.19, `shoulder ${side} at ${y}: ${(angle * 180) / Math.PI} degrees`)
      }
    }
  }
})

test('the oatmeal ribs fade into plain wool before the fabric changes direction at the shoulder', () => {
  const kit = new Wardrobe()
  kit.wear({ top: 'oat', trousers: 'indigo' })
  function contrast(map: DataTexture, start: number, end: number) {
    const { data, width, height } = map.image
    assert.ok(data)
    const first = Math.round(height * start)
    const last = Math.round(height * end)
    let sum = 0,
      squares = 0
    for (let x = 0; x < width; x++) {
      let column = 0
      for (let y = first; y < last; y++) column += data[(y * width + x) * 4]
      column /= last - first
      sum += column
      squares += column ** 2
    }
    return Math.sqrt(squares / width - (sum / width) ** 2)
  }
  const body = cloth(kit, 'Fir • stranded wool')
  const sleeves = cloth(kit, 'Set-in sleeves')
  assert.ok(contrast(body, 0.57, 0.83) < 12 && contrast(body, 0.215, 0.43) > 14)
  assert.ok(contrast(sleeves, 0.025, 0.215) < 12 && contrast(sleeves, 0.57, 0.82) > 14)
})

test('the Alpine knit crosses the chest and back and rises to the seams without carrying onto the sleeves', () => {
  const kit = new Wardrobe()
  const body = cloth(kit, 'Fir • stranded wool')
  const sleeve = cloth(kit, 'Set-in sleeves')
  const waist = swatch(body, 0.25, 0.48)
  const cap = swatch(sleeve, 0.03, 0.21)
  kit.wear({ top: 'alpine', trousers: 'indigo' })
  const { data, width, height } = body.image
  assert.ok(data)
  const aboveHem = Math.floor(height * 0.25)
  for (const u of [0.12, 0.25, 0.38, 0.62, 0.75, 0.88]) {
    const rows: number[] = []
    for (let y = aboveHem; y < height; y++) {
      const i = (y * width + Math.floor(width * u)) * 4
      if (data[i] > 145 && data[i + 1] > 130) rows.push(0.06 + (y / height) * 0.51)
    }
    const centre = u === 0.25 || u === 0.75
    assert.ok(rows.length > 20, `missing ivory stitches at ${u}`)
    assert.ok(Math.abs(rows[0] - (centre ? 0.336 : 0.36)) < 0.006)
    assert.ok(Math.abs(rows.at(-1)! - (centre ? 0.446 : 0.47)) < 0.006)
  }
  assert.deepEqual(swatch(body, 0.25, 0.48), waist)
  assert.deepEqual(swatch(sleeve, 0.03, 0.21), cap)
})

test('changing a top keeps the trousers and partner intact and puts the Alpine band at chest level', () => {
  const kit = new Wardrobe()
  const partner = new Wardrobe(true)
  const body = cloth(kit, 'Fir • stranded wool')
  const sleeves = cloth(kit, 'Set-in sleeves')
  const cuffs = cloth(kit, 'Turned wool cuffs')
  const legs = cloth(kit, 'Twill • articulated legs')
  const red = cloth(partner, 'Madder • stranded wool')
  const before = swatch(body, 0.58, 0.8)
  const partnerBefore = swatch(red, 0.58, 0.8)
  const legVersion = legs.version
  const cuffBefore = swatch(cuffs, 0.26, 0.63)
  kit.wear({ top: 'alpine', trousers: 'indigo' })
  const band = swatch(body, 0.58, 0.8)
  assert.ok(band[0] > before[0] + 35 && band[1] > before[1] + 25)
  assert.notDeepEqual(swatch(cuffs, 0.26, 0.63), cuffBefore)
  assert.deepEqual(swatch(red, 0.58, 0.8), partnerBefore)
  const version = body.version
  kit.wear({ top: 'alpine', trousers: 'indigo' })
  assert.equal(body.version, version)
  for (const top of ['glacier', 'oat', 'ochre'] as const) {
    kit.wear({ top, trousers: 'indigo' })
    plainShoulder(body, sleeves)
    const [r, g, b] = swatch(body, 0.62, 0.78)
    if (top === 'glacier') {
      assert.ok(b > r + 60 && b > g)
      assert.ok(swatch(sleeves, 0.75, 0.86)[2] < b - 30)
    } else if (top === 'oat') assert.ok(r > 165 && b > 125)
    else assert.ok(r > g && g > b && swatch(body, 0.3, 0.43)[0] < r - 20)
  }
  assert.equal(legs.version, legVersion)
  kit.wear()
  assert.deepEqual(swatch(body, 0.58, 0.8), before)
  assert.deepEqual(swatch(cuffs, 0.26, 0.63), cuffBefore)
})

test('trousers change from waist to ankle, with reinforced knees, without redressing the upper body', () => {
  const kit = new Wardrobe(true)
  const body = cloth(kit, 'Madder • stranded wool')
  const seat = cloth(kit, 'Twill • seat')
  const legs = cloth(kit, 'Twill • articulated legs')
  const indigo = swatch(legs, 0.22, 0.34)
  const rust = body.version
  for (const trousers of ['sand', 'lichen', 'graphite'] as const) {
    kit.wear({ top: 'team', trousers })
    const thigh = swatch(legs, 0.22, 0.34)
    const hip = swatch(seat, 0.22, 0.34)
    const knee = swatch(legs, 0.47, 0.51)
    assert.ok(thigh.every((value, j) => Math.abs(value - hip[j]) < 19))
    assert.ok(swatch(legs, 0.96, 0.99)[1] < thigh[1] - 9)
    if (trousers === 'sand') assert.ok(thigh[0] > 145 && thigh[1] > thigh[2])
    else if (trousers === 'lichen') assert.ok(thigh[1] > thigh[0] && knee[1] < thigh[1] - 12)
    else assert.ok(thigh[0] < 64 && thigh[2] < indigo[2] - 8)
    const dyed = legs.version
    kit.wear({ top: 'team', trousers })
    assert.equal(legs.version, dyed)
  }
  kit.wear()
  assert.deepEqual(swatch(legs, 0.22, 0.34), indigo)
  assert.equal(body.version, rust)
})

function legacyNormals(loft: Loft) {
  const { points, stride, size, n } = loft
  const normal = new Float32Array(points.count * 3)
  for (let row = 0; row < points.count; row += stride) {
    const before = row % size ? row - stride : row
    const after = (row + stride) % size ? row + stride : row
    for (let j = 0; j < n; j++) {
      const a = row + ((j + n - 1) % n)
      const b = row + ((j + 1) % n)
      const c = before + j
      const d = after + j
      const tx = points.getX(b) - points.getX(a)
      const ty = points.getY(b) - points.getY(a)
      const tz = points.getZ(b) - points.getZ(a)
      const vx = points.getX(d) - points.getX(c)
      const vy = points.getY(d) - points.getY(c)
      const vz = points.getZ(d) - points.getZ(c)
      let nx = ty * vz - tz * vy
      let ny = tz * vx - tx * vz
      let nz = tx * vy - ty * vx
      const len = Math.hypot(nx, ny, nz)
      if (len > 0) {
        const inv = 1 / len
        nx *= inv
        ny *= inv
        nz *= inv
      }
      const k = (row + j) * 3
      normal[k] = nx
      normal[k + 1] = ny
      normal[k + 2] = nz
    }
    const seam = (row + n) * 3
    const start = row * 3
    normal[seam] = normal[start]
    normal[seam + 1] = normal[start + 1]
    normal[seam + 2] = normal[start + 2]
  }
  return normal
}

test('loft.finish preserves legacy seam normal directions on bent paired copies', () => {
  const group = new Group()
  const loft = new Loft(
    group,
    'normal test',
    new MeshStandardMaterial(),
    12,
    [
      [0, 0.1, 0.08],
      [0.3, 0.12, 0.09],
      [0.62, 0.11, 0.075],
    ],
    0.08,
    [],
    2,
  )

  for (let copy = 0; copy < 2; copy++) {
    for (let row = 0; row < loft.rows.length; row++) {
      const [v, width, depth] = loft.rows[row]
      for (let j = 0; j < loft.stride; j++) {
        const id = copy * loft.size + row * loft.stride + j
        const t = j / loft.n
        const radius = 0.8 + 0.08 * Math.sin(13 * v + copy)
        const x = loft.cos[j] * width * radius + 0.01 * copy
        const y = v + 0.015 * Math.sin(t * Math.PI * 2 + v * 9 + copy * 0.7)
        const z = loft.sin[j] * depth * (1.1 - 0.07 * copy) + 0.02 * Math.cos(v * 7 - t * Math.PI * 3)
        loft.points.setXYZ(id, x, y, z)
      }
    }
  }

  const expected = legacyNormals(loft)
  loft.finish(new Vector3())
  const mesh = group.children[0]
  assert.ok(mesh instanceof Mesh)
  const normalAttribute = mesh.geometry.getAttribute('normal')
  const actual = normalAttribute.array as Float32Array

  for (let i = 0; i < expected.length; i++) {
    assert.ok(Math.abs(actual[i] - expected[i]) < 1e-6)
  }
})
