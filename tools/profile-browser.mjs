export function profilePlugin() {
  let injected = false
  return {
    name: 'profile-pitch',
    apply: 'build',
    enforce: 'pre',
    transform(source, id) {
      if (!id.endsWith('/src/pitch/open.ts')) return null
      const anchor = 'const inspect ='
      if (source.split(anchor).length !== 2) throw Error(`Expected exactly one "${anchor}" in ${id}`)
      injected = true
      const hook = 'window.diagnose({day, game, wall, stone, rig, green, valley, belay, sound, input, team})'
      return source.replace(anchor, `${hook}\n  ${anchor}`)
    },
    generateBundle() {
      if (!injected) throw Error('Profile build did not find src/pitch/open.ts')
    },
  }
}

export function installProfile() {
  const texture = {}
  const restore = []
  const prototype = WebGL2RenderingContext.prototype
  for (const method of ['texImage2D', 'texSubImage2D', 'texStorage2D', 'generateMipmap']) {
    const original = prototype[method]
    const stats = (texture[method] = { calls: 0, totalMs: 0, maxMs: 0 })
    prototype[method] = function (...args) {
      const start = performance.now()
      try {
        return original.apply(this, args)
      } finally {
        const ms = performance.now() - start
        stats.calls++
        stats.totalMs += ms
        stats.maxMs = Math.max(stats.maxMs, ms)
      }
    }
    restore.push(() => (prototype[method] = original))
  }

  window.diagnose = ({ day, game, wall, stone, rig, green, valley, belay, sound, input, team }) => {
    const startup = { sceneReadyMs: performance.now(), texture }
    const frames = []
    const drag = {}
    const unwrap = []
    let calls = []
    let parent, last, wallTime, request
    function boundary(now) {
      const time = performance.now()
      if (last !== undefined) frames.push({ rafMs: now - last, elapsedMs: time - wallTime, calls })
      calls = []
      last = now
      wallTime = time
      request = requestAnimationFrame(boundary)
    }
    request = requestAnimationFrame(boundary)
    day.reduce = () => {}
    for (const [object, methods, stage] of [
      [input, 'poll step begin move end press', 'input'],
      [input, 'draw', 'overlay'],
      [game, 'tick', 'game'],
      [wall, 'ray', 'ray'],
      [rig, 'update', 'camera'],
      [green, 'update', 'avatar'],
      [green.clothes, 'update', 'avatar.clothes'],
      [green.climber, 'update', 'avatar.climber'],
      [green.rack, 'setUsed update', 'avatar.rack'],
      [green.hardware, 'update', 'avatar.hardware'],
      [belay, 'draw', 'belay'],
      [team, 'advance publish', 'team'],
      [sound, 'update play', 'sound'],
      [sound, 'unlock', 'sound.unlock'],
      [day, 'update', 'lighting'],
      [valley, 'update', 'valley'],
      [stone, 'update deposit puff', 'stone'],
      [day, 'draw', 'draw'],
    ]) {
      for (const method of methods.split(' ')) {
        const original = object[method]
        if (typeof original !== 'function') throw Error(`Missing profiling stage ${stage}.${method}`)
        object[method] = function (...args) {
          const outer = parent
          parent = stage
          const start = performance.now()
          if (method === 'begin' && !drag.at) Object.assign(drag, { at: start, from: frames.length })
          try {
            return original.apply(this, args)
          } finally {
            const end = performance.now()
            calls.push([stage, end - start, outer])
            parent = outer
            if (stage === 'draw' && !startup.readyMs) {
              startup.readyMs = end
              startup.firstDrawMs = end - start
              for (const undo of restore) undo()
            }
            if (stage === 'draw' && drag.at && !drag.to && input.steering.live === 2) {
              drag.ms = end - drag.at
              drag.to = frames.length + 1
            }
          }
        }
        unwrap.push(() => (object[method] = original))
      }
    }
    window.profile = {
      day,
      rig,
      green,
      stone,
      valley,
      async measure(count) {
        await new Promise(requestAnimationFrame)
        const start = frames.length
        for (let i = 0; i < count; i++) await new Promise(requestAnimationFrame)
        const { size, calls, triangles } = window.pitch.read()
        return { buffer: size, calls, triangles, frames: frames.slice(start) }
      },
      finish() {
        cancelAnimationFrame(request)
        for (const undo of unwrap) undo()
        if (!drag.to) throw Error('Did not draw the first foot drag')
        const gl = day.renderer.getContext()
        const debug = gl.getExtension('WEBGL_debug_renderer_info')
        return {
          renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
          browser: navigator.userAgent,
          viewport: [innerWidth, innerHeight],
          dpr: devicePixelRatio,
          samples: day.target.samples,
          startup,
          firstDragMs: drag.ms,
          firstDragFrames: frames.slice(drag.from, drag.to),
        }
      },
    }
  }
}

export function renderBatches(
  { warmup, batch, rounds },
  { day, rig, stone, valley, green } = window.profile,
) {
  const { renderer, output } = day
  const gl = renderer.getContext()
  const pixels = new Uint8Array(4)
  const meshes = stone.group.children.filter((o) => o.isMesh)
  const trees = valley.group.children.filter((o) => o.geometry?.attributes.treeRoot)
  if (!trees.length || !meshes.length) throw Error('Expected trees and stone meshes')
  const plain = meshes[0].material.clone()
  const shader = output.material
  const copy = new shader.constructor({
    uniforms: shader.uniforms,
    vertexShader: shader.vertexShader,
    fragmentShader:
      'uniform sampler2D picture; varying vec2 vUv; void main(){gl_FragColor=texture2D(picture,vUv);}',
    depthTest: false,
    depthWrite: false,
  })
  const changes = {
    plainStone: [meshes, 'material', plain],
    noStone: [[stone.group], 'visible', false],
    noTrees: [trees, 'visible', false],
    noValley: [[valley.group], 'visible', false],
    noClimber: [[green.group], 'visible', false],
    noShadows: [[day.sun], 'castShadow', false],
    noPost: [[output], 'material', copy],
  }
  function draw(count) {
    for (let i = 0; i < count; i++) day.draw(rig.camera, rig.wallFocus)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  }
  function measure([objects = [], key, value] = []) {
    const before = objects.map((object) => object[key])
    try {
      for (const object of objects) object[key] = value
      draw(warmup)
      const start = performance.now()
      draw(batch)
      const ms = (performance.now() - start) / batch
      const { calls, triangles } = renderer.info.render
      return { ms, calls, triangles }
    } finally {
      objects.forEach((object, i) => (object[key] = before[i]))
    }
  }
  const results = {}
  try {
    for (const [name, change] of Object.entries(changes)) {
      const pairs = []
      for (let i = 0; i < rounds; i++) {
        const [normal, changed] =
          i % 2 ? [measure(change), measure()].reverse() : [measure(), measure(change)]
        pairs.push([normal.ms, changed.ms])
        results[name] = { calls: changed.calls, triangles: changed.triangles, pairs }
      }
    }
    return results
  } finally {
    plain.dispose()
    copy.dispose()
    day.draw(rig.camera, rig.wallFocus)
  }
}
