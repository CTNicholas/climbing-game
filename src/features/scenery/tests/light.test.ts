import assert from 'node:assert/strict'
import test from 'node:test'
import { DirectionalLight, Vector3 } from 'three'
import { aimShadow } from '../light'
import { SunPath } from '../sun'

test('a three-centimetre lip casts a distinct, short shadow throughout daylight from dawn to dusk', () => {
  const sun = new SunPath()
  for (let t = 335; t < 1170; t += 5) {
    sun.setTime(t)
    const { x, y, z } = sun.direction
    const shadow = (0.03 * Math.hypot(x, y)) / z
    assert.ok(y > 0 && shadow > 0.05 && shadow < 0.16, `${shadow} m at ${t} minutes`)
  }
})

test('the low evening sun warms the wall and valley together; dawn, noon and night have distinct light', () => {
  const sun = new SunPath()
  assert.equal(sun.minutes, 19 * 60)
  const start = sun.direction.clone()
  assert.ok(start.x < -0.8 && start.y > 0.07 && start.y < 0.16)
  assert.ok(sun.direct > 0.85 && sun.warm > 0.85 && sun.valley.r > sun.valley.b * 1.6)
  sun.setTime(6 * 60)
  assert.ok(sun.direction.x > 0.8 && Math.abs(start.y - sun.direction.y) < 1e-5)
  sun.setTime(12 * 60 + 30)
  assert.ok(sun.direction.y > 0.85 && sun.warm < 0.1 && sun.direct === 1)
  const day = sun.valley.g
  sun.setTime(0)
  assert.ok(sun.direction.y < 0 && !sun.direct && sun.valley.g < day * 0.16)
  const midnight = sun.direction.clone()
  sun.setTime(24 * 60)
  assert.ok(midnight.distanceTo(sun.direction) < 1e-6)
  sun.setTime(-300)
  assert.ok(start.distanceTo(sun.direction) < 1e-6)
  sun.setTime(NaN)
  assert.equal(sun.minutes, 19 * 60)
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
