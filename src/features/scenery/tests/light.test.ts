import assert from 'node:assert/strict'
import test from 'node:test'
import { DirectionalLight, Vector3 } from 'three'
import { aimShadow, sunDirection } from '../light'

test('a three-centimetre lip casts a distinct, short shadow down the wall throughout the sun cycle', () => {
  const direction = new Vector3()
  for (let t = 0; t <= 900; t += 15) {
    sunDirection(t, direction)
    const { x, y, z } = direction
    const shadow = (0.03 * Math.hypot(x, y)) / z
    assert.ok(y > 0 && shadow > 0.05 && shadow < 0.16, `${shadow} m at ${t} s`)
  }
})

test('weight shifts move the sun shadow map by whole texels instead of shimmering over stationary stone', () => {
  const sun = new DirectionalLight()
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -2.95, right: 2.95, top: 2.95, bottom: -2.95 })
  sun.shadow.camera.updateProjectionMatrix()
  const direction = new Vector3(-0.61, 0.724, 0.493).normalize()
  function project(hip: Vector3) {
    aimShadow(sun, direction, hip)
    assert.ok(sun.target.position.distanceTo(hip) < 0.0021)
    sun.updateMatrixWorld()
    sun.target.updateMatrixWorld()
    sun.shadow.updateMatrices(sun)
    return new Vector3(0.225, 1.59, 0).applyMatrix4(sun.shadow.matrix).multiplyScalar(2048)
  }
  const before = project(new Vector3(0, 0.67, 0.31))
  for (let j = 0; j < 90; j++) {
    const p = project(new Vector3(0.19 * Math.sin(j / 30), 0.67 + 0.004 * j, 0.31 + 0.001 * j)).sub(before)
    assert.ok(Math.abs(p.x - Math.round(p.x)) < 0.00001)
    assert.ok(Math.abs(p.y - Math.round(p.y)) < 0.00001)
  }
})
