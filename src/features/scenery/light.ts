import {
  ACESFilmicToneMapping,
  Color,
  DepthTexture,
  DirectionalLight,
  FogExp2,
  HalfFloatType,
  HemisphereLight,
  Mesh,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Object3D,
  type PerspectiveCamera,
} from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { clamp, ramp } from '../../core/math'
import { SunPath } from './sun'

const finish = /* glsl */ `
  uniform sampler2D picture, depths;
  uniform vec2 size, proj, range;
  uniform float wallFocus, panic;
  uniform bool smoothEdges;
  varying vec2 vUv;
  float zAt(vec2 uv){
    float raw=texture2D(depths,uv).r;
    return range.x*range.y/(range.y-(range.y-range.x)*raw);
  }
  vec3 recover(vec2 uv) {
    return vec3((uv*2.-1.)*proj,-1.)*zAt(uv);
  }
  float hash(vec2 p) { return fract(52.982*fract(dot(p,vec2(.06711056,.00583715)))); }
  float ao(vec3 v) {
    vec3 dx=dFdx(v), dy=dFdy(v);
    vec3 n=normalize(cross(dx,dy));
    if(-v.z>11. || dot(n,v)>0. || length(dx)+length(dy)>.087) return 1.;
    float angle=hash(floor(vUv*size))*6.283;
    vec2 axis=vec2(cos(angle),sin(angle));
    const mat2 spiral=mat2(-.73737,.67549,-.67549,-.73737);
    float obscured=0.;
    for(int i=1;i<=14;i++){
      float h=float(i)/14.;
      float r=.008+.164*h*h;
      axis=spiral*axis;
      vec3 d=recover(vUv+axis*r/(-2.*v.z*proj))-v;
      float dd=dot(d,d)+.000013;
      float incidence=(dot(n,d)-.0013)*inversesqrt(dd);
      obscured+=max(0.,incidence-.065)*max(0.,1.-dd/.047);
    }
    return max(.49,1.-obscured*.118);
  }
  vec3 neighbour(vec2 uv, vec3 centre, float blur) {
    if(blur>0. && zAt(uv)<30.) return centre;
    return texture2D(picture,uv).rgb;
  }
  void main(){
    vec3 p=recover(vUv);
    vec3 raw=texture2D(picture,vUv).rgb;
    float blur=wallFocus*smoothstep(32.,235.,-p.z);
    vec2 spread=mix(vec2(1.,0.),vec2(1.28,.64)*clamp(size.y/940.,.85,1.65),blur);
    vec2 u=spread/size, v=vec2(-spread.y,spread.x)/size;
    vec3 a=neighbour(vUv-u,raw,blur), b=neighbour(vUv+u,raw,blur);
    vec3 c=neighbour(vUv-v,raw,blur), d=neighbour(vUv+v,raw,blur);
    vec3 soft=(a+b+c+d)*.25;
    vec3 colour=raw+clamp((raw-soft)*.115,-.03,.03);
    if(smoothEdges){
      float edge=max(abs(a.g-b.g),abs(c.g-d.g))/(.16+raw.g+soft.g);
      colour=mix(colour,soft,.36*smoothstep(.36,.84,edge));
    }
    colour=mix(colour,soft,.82*blur)*ao(p);
    vec2 edge=vUv-.5;
    colour*=1.018-.285*dot(edge,edge);
    gl_FragColor=vec4(max(vec3(0.),colour),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float gray=dot(gl_FragColor.rgb,vec3(.24,.67,.09));
    gl_FragColor.rgb=mix(vec3(gray),gl_FragColor.rgb,.981)+
      vec3(.012,.016,.025)*(1.-gray)*(1.-gray) + (hash(gl_FragCoord.yx)-.5)*.009;
    if(panic>0.){
      float rim=smoothstep(.018,.37,dot(edge,edge));
      vec3 cold=mix(gl_FragColor.rgb,vec3(gray),.16+.52*rim)*vec3(.935,.987,1.05);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,cold*(1.035-.44*rim),panic);
    }
  }
`

const shadowX = new Vector3(),
  shadowY = new Vector3()

export function aimShadow(sun: DirectionalLight, direction: Vector3, at: Vector3) {
  const { camera, mapSize } = sun.shadow
  const dx = (camera.right - camera.left) / mapSize.x
  const dy = (camera.top - camera.bottom) / mapSize.y
  shadowX.crossVectors(camera.up, direction).normalize()
  shadowY.crossVectors(direction, shadowX)
  const x = at.dot(shadowX),
    y = at.dot(shadowY)
  sun.target.position
    .copy(at)
    .addScaledVector(shadowX, Math.round(x / dx) * dx - x)
    .addScaledVector(shadowY, Math.round(y / dy) * dy - y)
  sun.position.copy(sun.target.position).addScaledVector(direction, 10)
}

export class Daylight {
  readonly scene = new Scene()
  readonly renderer: WebGLRenderer
  readonly sky = new Sky()
  readonly sun = new DirectionalLight()
  readonly air = new HemisphereLight(0xbddeff, 0xf4dabf)
  readonly haze = new FogExp2(0xa0b9ce, 0.00031)
  readonly target: WebGLRenderTarget
  readonly clock = new SunPath()
  private bounce = new DirectionalLight(0xffe3cd, 0.69)
  private output: Mesh<PlaneGeometry, ShaderMaterial>
  private lens = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private size = new Vector2()
  private scale = 1

  constructor(canvas: HTMLCanvasElement) {
    const gl = (this.renderer = new WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      alpha: false,
    }))
    gl.toneMapping = ACESFilmicToneMapping
    gl.toneMappingExposure = 0.96
    gl.shadowMap.enabled = true
    gl.shadowMap.type = PCFShadowMap
    gl.info.autoReset = false
    this.target = new WebGLRenderTarget(1, 1, {
      type: gl.extensions.has('EXT_color_buffer_float') ? HalfFloatType : undefined,
      depthTexture: new DepthTexture(1, 1),
      samples: 4,
    })
    this.output = new Mesh(
      new PlaneGeometry(2, 2),
      new ShaderMaterial({
        uniforms: {
          picture: { value: this.target.texture },
          depths: { value: this.target.depthTexture },
          size: { value: this.size },
          wallFocus: { value: 1 },
          panic: { value: 0 },
          smoothEdges: { value: false },
          range: { value: new Vector2() },
          proj: { value: new Vector2() },
        },
        vertexShader: `varying vec2 vUv;
        void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
        fragmentShader: finish,
        depthWrite: false,
        depthTest: false,
      }),
    )
    this.output.frustumCulled = false
    const { sun, sky, scene } = this
    sky.scale.setScalar(16000)
    sky.renderOrder = 100
    const u = sky.material.uniforms
    u.rayleigh.value = 1.66
    u.mieCoefficient.value = 0.0076
    u.mieDirectionalG.value = 0.78
    u.cloudScale.value = 0.00145
    u.cloudSpeed.value = 0.000003
    u.cloudDensity.value = 0.36
    u.sunSize.value = 0.59

    sky.material.fragmentShader = sky.material.fragmentShader.replace(
      'gl_FragColor = vec4( texColor, 1.0 );',
      `
      float day=smoothstep(-.16,.13,vSunDirection.y);
      float dusk=day*(1.-smoothstep(.08,.44,vSunDirection.y));
      vec3 ground=mix(vec3(.006,.009,.021),vec3(.105,.111,.081),day);
      float rim=exp(-max(0.,direction.y)*7.);
      vec3 horizon=vec3(.64,.26,.092)*dusk*rim;
      vec3 night=vec3(.009,.016,.038)*(.54+1.42*rim)*(1.-day);
      vec3 radiance=mix(ground,texColor*.29+horizon+night,smoothstep(-.20,.009,direction.y));
      gl_FragColor=vec4(radiance,1.);`,
    )
    u.showSunDisc.value = 0
    this.update(0, new Vector3(0, 0.8, 0))

    const radiance = new Scene(),
      capture = new PMREMGenerator(gl)
    radiance.add(sky)
    scene.environment = capture.fromScene(radiance, 0.035, 0.1, 20000).texture
    capture.dispose()
    u.showSunDisc.value = 1

    scene.add(sky, sun, sun.target, this.air, this.bounce)
    scene.fog = this.haze
    scene.background = new Color(0xb8ccdc)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -2.95, right: 2.95, top: 2.95, bottom: -2.95, near: 1, far: 19 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias = -0.00012
    sun.shadow.normalBias = 0.0025
    sun.shadow.radius = 1.85
    this.resize()
  }

  resize() {
    const w = window.innerWidth,
      h = window.innerHeight
    const ratio = Math.min(devicePixelRatio, 1.75, Math.sqrt(2680000 / (w * h))) * this.scale

    this.size.set(Math.max(1, Math.floor(w * ratio)), Math.max(1, Math.floor(h * ratio)))
    this.renderer.setDrawingBufferSize(this.size.x, this.size.y, 1)
    this.target.samples = this.size.x * this.size.y > 1_800_000 || this.scale < 1 ? 0 : 4
    this.output.material.uniforms.smoothEdges.value = this.target.samples === 0
    this.target.setSize(this.size.x, this.size.y)
  }
  reduce() {
    if (this.scale <= 0.72) return
    this.scale *= 0.84
    this.resize()
  }

  update(t: number, at: Vector3, panic = 0) {
    const { sun, sky, air, bounce, clock } = this
    const { direction, daylight, direct, warm } = clock
    this.output.material.uniforms.panic.value = panic
    const wind = clamp(
      0.42 + 0.12 * Math.sin(0.65 * t) + 0.14 * Math.sin(0.21 * t + 1.4) + 0.1 * Math.sin(1.37 * t),
    )
    const bank = ramp(0.22, 0.96, 0.67 * Math.sin(t * 0.031 - 0.4) + 0.4 * Math.sin(t * 0.096 + 0.16))

    const u = sky.material.uniforms
    u.time.value = t
    u.sunPosition.value.copy(direction)
    u.cloudCoverage.value = 0.31 + 0.286 * bank
    const gold = warm * (1 - 0.35 * bank)
    sun.intensity = (5.08 + 0.94 * warm - 3.61 * bank) * direct
    sun.color.setRGB(1, 0.849 + 0.083 * bank - 0.31 * gold, 0.696 + 0.16 * bank - 0.468 * gold)
    air.intensity = 0.23 + daylight * (0.82 - 0.12 * warm + 0.63 * bank)
    air.color.setRGB(0.28 + 0.23 * daylight, 0.5 + 0.23 * daylight, 1)
    air.groundColor.setRGB(0.49 + 0.42 * daylight, 0.53 + 0.17 * daylight, 0.69 - 0.17 * daylight)
    bounce.position.set(-direction.x, -0.12, -0.62)
    bounce.intensity = 0.1 + 0.59 * daylight + 0.12 * warm
    bounce.color.setRGB(1, 0.77 - 0.16 * warm, 0.62 - 0.23 * warm)
    this.scene.environmentIntensity = (0.098 + 0.038 * bank) * (0.18 + 0.82 * daylight)
    this.haze.color.copy(clock.horizon)
    this.haze.density = 0.000219 + 0.000097 * bank + 0.000064 * warm

    aimShadow(sun, direction, at)
    return wind
  }

  async prepare(model: Object3D, camera: PerspectiveCamera) {
    const gl = this.renderer
    const previous = gl.getRenderTarget()
    gl.setRenderTarget(this.target)
    let ready
    try {
      ready = gl.compileAsync(model, camera, this.scene)
    } finally {
      gl.setRenderTarget(previous)
    }
    await ready
    for (const program of gl.info.programs ?? []) program.getUniforms()
  }

  draw(camera: PerspectiveCamera, wallFocus = 1) {
    const gl = this.renderer
    gl.info.reset()
    gl.setRenderTarget(this.target)
    gl.render(this.scene, camera)
    gl.setRenderTarget(null)
    const u = this.output.material.uniforms
    u.wallFocus.value = wallFocus
    u.range.value.set(camera.near, camera.far)
    u.proj.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5])
    gl.render(this.output, this.lens)
  }
}
