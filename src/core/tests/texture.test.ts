import assert from 'node:assert/strict'
import test from 'node:test'
import { ImageBitmapLoader, Texture, TextureLoader } from 'three'
import { loadTexture } from '../texture'

test('stone scans flip once at decode, while the packed valley and hand UVs keep their orientation', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap')
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'createImageBitmap', previous)
    else Reflect.deleteProperty(globalThis, 'createImageBitmap')
  })
  Object.defineProperty(globalThis, 'createImageBitmap', { value: () => {}, configurable: true })
  const decoded = {} as ImageBitmap
  const orientations: (string | undefined)[] = []
  t.mock.method(ImageBitmapLoader.prototype, 'loadAsync', async function (this: ImageBitmapLoader) {
    orientations.push(this.options.imageOrientation)
    assert.equal(this.options.colorSpaceConversion, 'none')
    assert.equal(this.options.premultiplyAlpha, 'none')
    return decoded
  })
  for (const flip of [true, false]) {
    const texture = await loadTexture('map.webp', flip)
    assert.equal(texture.image, decoded)
    assert.ok(texture.version > 0)
  }
  assert.deepEqual(orientations, ['flipY', 'none'])
  Reflect.deleteProperty(globalThis, 'createImageBitmap')
  t.mock.method(TextureLoader.prototype, 'loadAsync', async () => new Texture())
  assert.equal((await loadTexture('land.webp', false)).flipY, false)
  assert.equal((await loadTexture('shear.webp', true)).flipY, true)
})
