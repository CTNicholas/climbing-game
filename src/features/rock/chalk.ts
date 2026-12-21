import { DataTexture, LinearFilter, RedFormat, type Vector3 } from 'three'

const width = 1024

export class Chalk extends DataTexture {
  private readonly pixels: Uint8Array
  private seed = 1327

  constructor() {
    const pixels = new Uint8Array(width * width * 2)
    super(pixels, width, width * 2, RedFormat)
    this.pixels = pixels
    this.magFilter = this.minFilter = LinearFilter
    this.needsUpdate = true
  }

  private random() {
    return (this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0) / 4294967296
  }

  reset() {
    this.pixels.fill(0)
    this.seed = 1327
    this.needsUpdate = true
  }

  deposit(at: Vector3) {
    const x = ((at.x + 2) * width) / 4
    const y = ((at.y + 2.25) * width) / 4
    for (let k = 0; k < 4; k++) {
      const dx = x + (k - 1.5) * 5
      const dy = y + this.random() * 4
      for (let n = 0; n < 46; n++) {
        const r = this.random() ** 2
        const i = Math.floor(dx + (this.random() - 0.5) * (5 + 8 * r))
        const j = Math.floor(dy - this.random() * (3 + 12 * r))
        if (i < 1 || i >= width - 1 || j < 1 || j >= width * 2 - 1) continue
        const a = j * width + i
        this.pixels[a] = Math.min(10, this.pixels[a] + 1 + this.random() * 4)
      }
    }
    this.needsUpdate = true
  }
}
