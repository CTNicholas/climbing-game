import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Vector2, type Vector3 } from 'three'

const capacity = 56

export class Dust {
  private readonly positions = new Float32Array(capacity * 3)
  private readonly velocity = new Float32Array(capacity * 3)
  private readonly particles = new Float32Array(capacity * 3)
  private count = 0
  private seed = 67
  readonly points: Points<BufferGeometry, ShaderMaterial>

  constructor() {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3))
    geometry.setAttribute('particle', new BufferAttribute(this.particles, 3))
    const size = new Vector2()
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { size: { value: size } },
      vertexShader: /* glsl */ `
        uniform vec2 size;
        attribute vec3 particle;
        varying float alpha;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * p;
          float pixels=.5*size.y*projectionMatrix[1][1]/max(.05,-p.z);
          gl_PointSize=clamp(pixels*particle.y*(1.7-particle.x),1.,38.);
          alpha=particle.z*particle.x*smoothstep(0.,.12,1.-particle.x);
        }`,
      fragmentShader: /* glsl */ `
        varying float alpha;
        void main() {
          vec2 d=2.*gl_PointCoord-1.;
          float density=max(0.,1.-dot(d,d));
          gl_FragColor=vec4(.94,.91,.85,alpha*density*density);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    this.points = new Points(geometry, material)
    this.points.frustumCulled = false
    this.points.onBeforeRender = (gl) => gl.getDrawingBufferSize(size)
    this.reset()
  }

  reset() {
    this.count = 0
    this.seed = 67
    this.points.visible = false
    this.points.geometry.setDrawRange(0, 0)
  }

  private random() {
    return (this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0) / 4294967296
  }

  release(at: Vector3, strength: number, slip: boolean) {
    const count = Math.min(capacity, Math.round(4 + 9 * strength))
    const drop = Math.max(0, this.count + count - capacity)
    if (drop) {
      for (const data of [this.positions, this.velocity, this.particles]) data.copyWithin(0, drop * 3)
      this.count -= drop
    }
    for (let n = 0; n < count; n++) {
      const i = this.count++ * 3
      const grain = slip || n % 4 === 0
      this.positions[i] = at.x + (this.random() - 0.5) * 0.082
      this.positions[i + 1] = at.y + (this.random() - 0.5) * 0.024
      this.positions[i + 2] = at.z + 0.023
      this.velocity[i] = (this.random() - 0.5) * (slip ? 0.15 : 0.52)
      this.velocity[i + 1] = slip ? -0.18 - this.random() * 0.32 : 0.09 + this.random() * 0.22
      this.velocity[i + 2] = 0.05 + this.random() * 0.22
      this.particles[i] = 1
      this.particles[i + 1] = (grain ? 0.005 : 0.031) * (0.72 + this.random() * 0.84)
      this.particles[i + 2] = grain ? 0.145 : 0.044
    }
  }

  update(dt: number, wind: number) {
    if (!this.count) return
    const { positions, velocity, particles } = this
    let active = 0
    for (let i = 0; i < this.count * 3; i += 3) {
      const life = particles[i] - dt * (1.68 + particles[i + 1] * 9)
      if (life <= 0) continue
      const k = active++ * 3
      particles[k] = life
      particles[k + 1] = particles[i + 1]
      particles[k + 2] = particles[i + 2]
      velocity[i] += wind * dt * 0.3
      velocity[i + 1] -= dt * 0.89
      for (let j = 0; j < 3; j++) {
        velocity[k + j] = velocity[i + j]
        positions[k + j] = positions[i + j] + velocity[i + j] * dt
      }
    }
    this.count = active
    const { geometry } = this.points
    geometry.setDrawRange(0, active)
    this.points.visible = active > 0
    if (active) geometry.attributes.position.needsUpdate = geometry.attributes.particle.needsUpdate = true
  }
}
