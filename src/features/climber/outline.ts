import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DstAlphaFactor,
  GreaterDepth,
  Mesh,
  NoBlending,
  OneFactor,
  OneMinusDstAlphaFactor,
  Points,
  ShaderMaterial,
  SkinnedMesh,
  Vector2,
  ZeroFactor,
  type Group,
  type Material,
  type Vector3,
} from 'three'
import { ramp } from '../../core/math'
import type { Wardrobe } from './wardrobe'

const fadeIn = 0.18
const empty: readonly Vector3[] = []

function silhouette(expand: number, light: number) {
  return new ShaderMaterial({
    uniforms: { expand: { value: expand }, light: { value: light } },
    vertexShader: `
      #include <skinning_pars_vertex>
      uniform float expand;
      varying float coverage;
      void main() {
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        transformed += expand * normalize(objectNormal);
        #include <project_vertex>
        #ifdef USE_SKINNING
          coverage = smoothstep(-.008, .021, position.y);
        #else
          coverage = 1.;
        #endif
      }`,
    fragmentShader: `
      varying float coverage;
      uniform float light;
      void main() {
        if (coverage <= 0.) discard;
        gl_FragColor = vec4(vec3(1., .86, .66) * light * coverage, 1.);
      }`,
    transparent: true,
    depthWrite: false,
    depthFunc: GreaterDepth,
    blending: CustomBlending,
    blendSrc: OneMinusDstAlphaFactor,
    blendDst: expand ? OneFactor : DstAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: ZeroFactor,
  })
}

function contour(part: Mesh, material: Material) {
  if (!(part instanceof SkinnedMesh)) return new Mesh(part.geometry, material)
  const mesh = new SkinnedMesh(part.geometry, material)
  mesh.bind(part.skeleton, part.bindMatrix)
  mesh.boundingSphere = part.boundingSphere
  return mesh
}

function coveredSlots() {
  const size = new Vector2()
  const light = new ShaderMaterial({
    uniforms: { size: { value: size }, count: { value: 0 } },
    vertexShader: `
      uniform vec2 size;
      uniform float count;
      varying float strength;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * p;
        float rim = step(count, float(gl_VertexID));
        strength = mix(.065, .86, rim);
        float scale = size.y * projectionMatrix[1][1] / max(.05, -p.z);
        gl_PointSize = mix(.013, .023, rim) * clamp(scale, 220., 1800.);
      }`,
    fragmentShader: `
      varying float strength;
      void main() {
        vec2 d = 2. * gl_PointCoord - 1.;
        float falloff = 1. - smoothstep(.12, 1., dot(d, d));
        gl_FragColor = vec4(vec3(1., .63, .2) * strength, 1.) * falloff;
      }`,
    transparent: true,
    depthWrite: false,
    depthFunc: GreaterDepth,
    blending: CustomBlending,
    blendSrc: OneMinusDstAlphaFactor,
    blendDst: OneFactor,
    blendSrcAlpha: OneMinusDstAlphaFactor,
    blendDstAlpha: OneFactor,
  })
  const trace = new Points(new BufferGeometry(), light)
  trace.frustumCulled = trace.visible = false
  trace.onBeforeRender = (gl) => gl.getDrawingBufferSize(size)
  return trace
}

export class LimbOutline {
  private readonly covers = new Set<Material>()
  private readonly layers: { mesh: Mesh; bit: number }[] = []
  private readonly trace = coveredSlots()
  private slots = empty
  private active = 0
  private age = 0

  constructor(climber: Group, clothing: Wardrobe, harness: Group) {
    const hands: SkinnedMesh[] = []
    for (const group of [climber, clothing.group, harness]) {
      group.traverse((part) => {
        if (part instanceof SkinnedMesh) hands.push(part)
        else if (part instanceof Mesh && !clothing.footwear.includes(part)) {
          const materials = Array.isArray(part.material) ? part.material : [part.material]
          for (const material of materials) if (!material.transparent) this.covers.add(material)
        }
      })
    }
    for (const material of this.covers) material.blending = NoBlending
    climber.add(this.trace)
    const layers = [silhouette(0, 0.019), silhouette(0.0055, 0.34)]
    for (const [i, part] of [...hands, ...clothing.footwear].entries()) {
      for (const [index, material] of layers.entries()) {
        const mesh = contour(part, material)
        mesh.visible = false
        mesh.renderOrder = 10 + index
        part.add(mesh)
        this.layers.push({ mesh, bit: 1 << i })
      }
    }
  }

  private traceSlots(slots: readonly Vector3[]) {
    this.slots = slots
    this.trace.visible = slots.length > 0
    if (!this.trace.visible) return
    const { geometry, material } = this.trace
    const count = slots.length
    material.uniforms.count.value = count
    let positions = geometry.getAttribute('position')
    if (!positions || positions.count < 2 * count) {
      geometry.dispose()
      positions = new BufferAttribute(new Float32Array(6 * Math.max(256, count * 2)), 3)
      geometry.setAttribute('position', positions)
    }
    slots.forEach((p, i) => {
      positions.setXYZ(i, p.x, p.y, p.z)
      positions.setXYZ(i + count, p.x, p.y, p.z)
    })
    positions.needsUpdate = true
    geometry.setDrawRange(0, 2 * count)
  }

  show(mask: number, dt: number, slots: readonly Vector3[] = empty) {
    const on = mask || slots.length
    if (mask === this.active && slots === this.slots && (!on || this.age >= fadeIn)) return
    this.age = on && (this.active || this.slots.length) ? this.age + dt : 0
    if (slots !== this.slots) this.traceSlots(slots)
    const opacity = 1 - 0.32 * ramp(0, fadeIn, this.age)
    for (const cover of this.covers) cover.opacity = opacity
    if (mask !== this.active) {
      this.active = mask
      for (const { mesh, bit } of this.layers) mesh.visible = !!(mask & bit)
    }
  }
}
