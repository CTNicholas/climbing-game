import {
  CustomBlending,
  DstAlphaFactor,
  GreaterDepth,
  Mesh,
  NoBlending,
  OneFactor,
  OneMinusDstAlphaFactor,
  ShaderMaterial,
  SkinnedMesh,
  ZeroFactor,
  type Group,
  type Material,
} from 'three'
import { ramp } from '../../core/math'

const fadeIn = 0.18

function silhouette(expand: number, light: number) {
  return new ShaderMaterial({
    uniforms: { expand: { value: expand }, light: { value: light } },
    vertexShader: `
      #include <skinning_pars_vertex>
      uniform float expand;
      varying float wrist;
      void main() {
        #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        transformed += expand * normalize(objectNormal);
        #include <project_vertex>
        wrist = smoothstep(-.008, .021, position.y);
      }`,
    fragmentShader: `
      varying float wrist;
      uniform float light;
      void main() {
        if (wrist <= 0.) discard;
        gl_FragColor = vec4(vec3(1., .86, .66) * light * wrist, 1.);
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

export class HandOutline {
  private readonly covers = new Set<Material>()
  private readonly layers: { mesh: SkinnedMesh; bit: number }[] = []
  private active = 0
  private age = 0

  constructor(climber: Group, clothing: Group) {
    const hands: SkinnedMesh[] = []
    for (const group of [climber, clothing]) {
      group.traverse((part) => {
        if (part instanceof SkinnedMesh) hands.push(part)
        else if (part instanceof Mesh) {
          const materials = Array.isArray(part.material) ? part.material : [part.material]
          for (const material of materials) if (!material.transparent) this.covers.add(material)
        }
      })
    }
    for (const material of this.covers) material.blending = NoBlending
    const layers = [silhouette(0, 0.019), silhouette(0.005, 0.266)]
    for (const [i, hand] of hands.entries()) {
      for (const [index, material] of layers.entries()) {
        const mesh = new SkinnedMesh(hand.geometry, material)
        mesh.bind(hand.skeleton, hand.bindMatrix)
        mesh.boundingSphere = hand.boundingSphere
        mesh.visible = false
        mesh.renderOrder = 10 + index
        hand.add(mesh)
        this.layers.push({ mesh, bit: 1 << i })
      }
    }
  }

  show(mask: number, dt: number) {
    if (mask === this.active && (!mask || this.age >= fadeIn)) return
    this.age = mask && this.active ? this.age + dt : 0
    const opacity = 1 - 0.32 * ramp(0, fadeIn, this.age)
    for (const cover of this.covers) cover.opacity = opacity
    if (mask !== this.active) {
      this.active = mask
      for (const { mesh, bit } of this.layers) mesh.visible = !!(mask & bit)
    }
  }
}
