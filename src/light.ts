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
  type PerspectiveCamera,
} from 'three'
import { Sky } from 'three/addons/objects/Sky.js'
import { clamp, ramp } from './core/math'

// A small-radius obscurance pass for contact under the fingers, gear and cloth.
// Samples use view-space metres so the effect doesn't swell as the lens zooms.
const finish = /* glsl */ `
  uniform sampler2D picture, depths;
  uniform vec2 size, proj, range;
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
    return max(.44,1.-obscured*.132);
  }
  void main(){
    vec3 p=recover(vUv);
    vec3 raw=texture2D(picture,vUv).rgb;
    vec2 u=vec2(1./size.x,0.), v=vec2(0.,1./size.y);
    vec3 soft=(texture2D(picture,vUv-u).rgb+texture2D(picture,vUv+u).rgb+
      texture2D(picture,vUv-v).rgb+texture2D(picture,vUv+v).rgb)*.25;
    vec3 colour=(raw+clamp((raw-soft)*.17,-.035,.035))*ao(p);
    vec2 edge=vUv-.5;
    colour*=1.035-.40*dot(edge,edge);
    gl_FragColor=vec4(max(vec3(0.),colour),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float gray=dot(gl_FragColor.rgb,vec3(.24,.67,.09));
    gl_FragColor.rgb=mix(vec3(gray),gl_FragColor.rgb,1.026)+
      vec3(.008,.013,.021)*(1.-gray)*(1.-gray) + (hash(gl_FragCoord.yx)-.5)*.012;
  }
`

export class Daylight {
  readonly scene = new Scene()
  readonly renderer: WebGLRenderer
  readonly sky = new Sky()
  readonly sun = new DirectionalLight()
  readonly air = new HemisphereLight(0xc6e0ff, 0xe4c8ac)
  readonly haze = new FogExp2(0xa0b9ce, 0.00031)
  readonly target: WebGLRenderTarget
  private direction = new Vector3()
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
    // Don't bounce an equally bright second sky up out of the valley. The
    // lower hemisphere seen by the climber is rock, talus and dark forest.
    sky.material.fragmentShader = sky.material.fragmentShader.replace(
      'gl_FragColor = vec4( texColor, 1.0 );',
      `
      vec3 ground=vec3(.105,.111,.081);
      vec3 radiance=mix(ground,texColor*.29,smoothstep(-.20,.009,direction.y));
      gl_FragColor=vec4(radiance,1.);`,
    )
    u.showSunDisc.value = 0
    this.update(0, new Vector3(0, 0.8, 0))

    // Filter the actual dome for indirect illumination and metal reflections.
    const radiance = new Scene(),
      capture = new PMREMGenerator(gl)
    radiance.add(sky)
    scene.environment = capture.fromScene(radiance, 0.035, 0.1, 20000).texture
    capture.dispose()
    u.showSunDisc.value = 1
    // Diffuse return from the pale wall onto the otherwise backlit climber.
    const bounce = new DirectionalLight(0xffe1c8, 0.53)
    bounce.position.set(0.72, -0.12, -0.62)
    scene.add(sky, sun, sun.target, this.air, bounce)
    scene.fog = this.haze
    scene.background = new Color(0xb8ccdc)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -2.95, right: 2.95, top: 2.95, bottom: -2.95, near: 1, far: 19 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias = -0.00012
    sun.shadow.normalBias = 0.0025
    sun.shadow.radius = 2
    this.resize()
  }

  resize() {
    const w = window.innerWidth,
      h = window.innerHeight
    const ratio = Math.min(devicePixelRatio, 1.75, Math.sqrt(2680000 / (w * h))) * this.scale
    // Three floors the drawing buffer but rounds the viewport. A one-pixel
    // difference duplicates the centre depth sample and breaks the AO normal
    // down a whole column. Size both passes with the same integer pixels.
    this.size.set(Math.max(1, Math.floor(w * ratio)), Math.max(1, Math.floor(h * ratio)))
    this.renderer.setDrawingBufferSize(this.size.x, this.size.y, 1)
    this.target.setSize(this.size.x, this.size.y)
  }
  reduce() {
    if (this.scale <= 0.72) return
    this.scale *= 0.84
    this.resize()
  }

  update(t: number, at: Vector3) {
    const { sun, sky, air, direction } = this
    const wind = clamp(
      0.42 + 0.12 * Math.sin(0.65 * t) + 0.14 * Math.sin(0.21 * t + 1.4) + 0.1 * Math.sin(1.37 * t),
    )
    const bank = ramp(0.22, 0.96, 0.67 * Math.sin(t * 0.031 - 0.4) + 0.4 * Math.sin(t * 0.096 + 0.16))
    const hour = 0.21 * Math.sin(0.007 * t)
    // Light across the face so flakes, fingers and folds cast readable
    // shadows. A cloud softens that contrast by trading sun for skylight.
    direction.set(-0.69 + hour, 0.63 - 0.33 * hour, 0.49 + 0.63 * hour).normalize()
    const u = sky.material.uniforms
    u.time.value = t
    u.sunPosition.value.copy(direction)
    u.cloudCoverage.value = 0.31 + 0.286 * bank
    sun.intensity = 5.58 - 3.89 * bank
    sun.color.setRGB(1, 0.823 + 0.095 * bank, 0.658 + 0.185 * bank)
    air.intensity = 0.78 + 0.53 * bank
    this.scene.environmentIntensity = 0.067 + 0.031 * bank
    this.haze.density = 0.000219 + 0.000097 * bank
    // Snap the local shadow volume to texels, avoiding swimming at rest.
    sun.target.position.set(
      Math.round(at.x * 330) / 330,
      Math.round(at.y * 330) / 330,
      Math.round(at.z * 330) / 330,
    )
    sun.position.copy(sun.target.position).addScaledVector(direction, 10)
    return wind
  }

  draw(camera: PerspectiveCamera) {
    const gl = this.renderer
    gl.info.reset()
    gl.setRenderTarget(this.target)
    gl.render(this.scene, camera)
    gl.setRenderTarget(null)
    const u = this.output.material.uniforms
    u.range.value.set(camera.near, camera.far)
    u.proj.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5])
    gl.render(this.output, this.lens)
  }
}
