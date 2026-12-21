import { ImageBitmapLoader, Texture, TextureLoader } from 'three'

export async function loadTexture(url: string, flipY: boolean) {
  if (typeof createImageBitmap !== 'function') {
    const texture = await new TextureLoader().loadAsync(url)
    texture.flipY = flipY
    return texture
  }
  const image = await new ImageBitmapLoader()
    .setOptions({
      imageOrientation: flipY ? 'flipY' : 'none',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    })
    .loadAsync(url)
  const texture = new Texture(image)
  texture.needsUpdate = true
  return texture
}
