import { Vector3, type Camera } from 'three'
import type { Pose, SoundCue } from '../../core/rig'

const tau = 2 * Math.PI
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
type Clip = SoundCue | 'bird' | 'heartbeat'
type Layer = { gain: AudioParam; frequency: AudioParam; pan: AudioParam }
type Voice = {
  buffer: AudioBuffer
  gain: GainNode
  panner: PannerNode
  level: number
  freeAt: number
}
type Mix = {
  ctx: AudioContext
  master: AudioParam
  wind: Layer
  valley: Layer
  breath: Layer
  voices: Record<Clip, Voice>
}
type PreparedMix = {
  ctx: AudioContext
  white: AudioBuffer
  pink: AudioBuffer
  clips: Record<Clip, AudioBuffer>
}

function ended(this: AudioScheduledSourceNode) {
  this.disconnect()
}

export class Foley {
  private mix?: Mix
  private prepared?: PreparedMix
  private pausedState = false
  private mutedState = false
  private rngState = 0x6a09e667
  private elapsed = 0
  private effort = 0
  private alarmed = false
  private nextMixAt = 0
  private nextBirdAt = 0
  private bird = new Vector3()

  constructor() {
    this.prepare()
  }

  unlock(): void {
    if (!this.mix) {
      this.prepare()
      const prepared = this.prepared
      if (!prepared) return
      try {
        this.mix = this.buildMix(prepared)
        this.nextBirdAt = prepared.ctx.currentTime + this.randRange(7, 15)
        this.setVolume()
      } catch {
        const { ctx } = prepared
        this.prepared = undefined
        this.mix = undefined
        void ctx?.close().catch(() => {})
        return
      }
    }
    const { ctx } = this.mix
    if (!this.pausedState && ctx.state !== 'running') void ctx.resume().catch(() => {})
  }

  pause(value: boolean): void {
    if (value === this.pausedState) return
    this.pausedState = value
    if (!this.mix) return
    this.setVolume()
    const { ctx } = this.mix
    void (value ? ctx.suspend() : ctx.resume()).catch(() => {})
  }

  mute(value: boolean): void {
    this.mutedState = value
    this.setVolume()
    if (!value && this.mix) this.nextBirdAt = Math.max(this.nextBirdAt, this.mix.ctx.currentTime + 3)
  }

  private setVolume() {
    if (!this.mix) return
    const { ctx, master } = this.mix
    const now = ctx.currentTime
    const volume = master.value
    master.cancelScheduledValues(now)
    master.setValueAtTime(volume, now)
    master.linearRampToValueAtTime(this.mutedState || this.pausedState ? 0 : 0.48, now + 0.03)
  }

  update(camera: Camera, p: Pose, dt: number, wind: number, tension: number): void {
    if (!this.mix || this.pausedState || this.mutedState) return
    const { ctx, valley, breath, voices } = this.mix
    const now = ctx.currentTime
    const step = Math.min(0.1, Math.max(0, dt))
    this.elapsed += step

    this.effort = Math.max(
      clamp01(p.effort),
      0.65 * clamp01((tension - 950) / 1400),
      this.effort * Math.exp(-step * 0.7),
    )
    if (now < this.nextMixAt) return
    this.nextMixAt = now + 0.014

    camera.updateWorldMatrix(true, false)
    const m = camera.matrixWorld.elements
    const listener = ctx.listener

    if (listener.positionX) {
      listener.positionX.value = m[12]
      listener.positionY.value = m[13]
      listener.positionZ.value = m[14]
      listener.forwardX.value = -m[8]
      listener.forwardY.value = -m[9]
      listener.forwardZ.value = -m[10]
      listener.upX.value = m[4]
      listener.upY.value = m[5]
      listener.upZ.value = m[6]
    } else {
      listener.setPosition(m[12], m[13], m[14])
      listener.setOrientation(-m[8], -m[9], -m[10], m[4], m[5], m[6])
    }

    const w = clamp01(wind)
    const gust = w * (0.85 + 0.15 * Math.sin(this.elapsed * 1.93))
    const ambient = 1 - 0.81 * p.panic
    const fade = p.panic > 0 ? 0.055 : 0.24
    this.mix.wind.gain.setTargetAtTime((0.032 + 0.067 * gust) * ambient, now, fade)
    this.mix.wind.frequency.setTargetAtTime(580 + 1260 * gust, now, 0.28)
    valley.gain.setTargetAtTime((0.046 + 0.009 * Math.sin(this.elapsed * 0.25)) * ambient, now, fade)
    valley.pan.setTargetAtTime(0.46 * m[2], now, 0.12)
    if (p.panic < 0.04) this.alarmed = false
    if (!this.alarmed && p.panic > 0.18) {
      this.alarmed = true
      this.trigger(voices.heartbeat, p.head, 1, 1)
    }

    const dx = p.head.x - m[12],
      dy = p.head.y - m[13],
      dz = p.head.z - m[14]
    const distance = Math.hypot(dx, dy, dz)
    const right = (dx * m[0] + dy * m[1] + dz * m[2]) / Math.max(0.85, distance)
    const pulse = Math.pow(clamp01(Math.abs(p.airflow)), 1.45)
    const level =
      (pulse * (0.091 + 0.32 * this.effort + 0.16 * p.panic)) / (1 + 0.63 * Math.max(0, distance - 0.25))
    breath.gain.setTargetAtTime(level, now, 0.065)
    breath.pan.setTargetAtTime(0.82 * right, now, 0.04)
    breath.frequency.setTargetAtTime((p.airflow > 0 ? 1340 : 820) + 370 * this.effort, now, 0.085)

    if (now >= this.nextBirdAt && !this.alarmed) {
      const az = this.randRange(-1.32, 1.32),
        r = this.randRange(22, 52)
      this.bird.set(m[12] + r * Math.sin(az), m[13] + this.randRange(-12, 8), m[14] + r * Math.cos(az))
      this.trigger(
        voices.bird,
        this.bird,
        1 - 0.5 * w,
        this.randRange(0.84, 1.14),
        this.rand() < 0.45 ? 0.17 : 0,
      )
      this.nextBirdAt = now + this.randRange(14, 30)
    }
  }

  play(cue: SoundCue, at: Vector3, amount = 1): void {
    if (!this.mix || this.pausedState || this.mutedState || !(amount > 0.001)) return
    const voice = this.mix.voices[cue]
    if (this.mix.ctx.currentTime < voice.freeAt) return
    this.trigger(voice, at, Math.sqrt(clamp01(amount)), this.randRange(0.92, 1.08))
  }

  private trigger(voice: Voice, at: Vector3, amount: number, rate: number, offset = 0) {
    const { gain, panner, buffer } = voice
    const ctx = gain.context
    const now = ctx.currentTime

    voice.freeAt = now + (buffer.duration - offset) / rate + 0.012
    if (panner.positionX) {
      panner.positionX.value = at.x
      panner.positionY.value = at.y
      panner.positionZ.value = at.z
    } else panner.setPosition(at.x, at.y, at.z)
    gain.gain.value = voice.level * amount
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.playbackRate.value = rate
    src.connect(gain)
    src.onended = ended
    src.start(now, offset)
  }

  private prepare() {
    if (this.prepared || this.mix) return
    if (typeof window === 'undefined') return
    let ctx: AudioContext | undefined
    try {
      const Ctx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      ctx = new Ctx()
      this.prepared = {
        ctx,
        white: this.makeNoiseBuffer(ctx, 3.63, 'white'),
        pink: this.makeNoiseBuffer(ctx, 5.17, 'pink'),
        clips: {
          hand: this.makeClip(ctx, 'hand', 0.14),
          foot: this.makeClip(ctx, 'foot', 0.18),
          push: this.makeClip(ctx, 'push', 0.19),
          slip: this.makeClip(ctx, 'slip', 0.26),
          gear: this.makeClip(ctx, 'gear', 0.21),
          catch: this.makeClip(ctx, 'catch', 0.32),
          finish: this.makeClip(ctx, 'finish', 0.43),
          bird: this.makeClip(ctx, 'bird', 0.29),
          heartbeat: this.makeClip(ctx, 'heartbeat', 0.44),
        },
      }
      void ctx.suspend().catch(() => {})
    } catch {
      this.prepared = undefined
      void ctx?.close().catch(() => {})
    }
  }

  private buildMix(prepared: PreparedMix): Mix {
    const { ctx, white, pink, clips } = prepared
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -16
    compressor.knee.value = 10
    compressor.ratio.value = 7
    compressor.attack.value = 0.002
    compressor.release.value = 0.18
    const master = ctx.createGain()
    master.gain.value = 0

    compressor.connect(master).connect(ctx.destination)

    const layer = (
      buffer: AudioBuffer,
      rate: number,
      highpass: number,
      frequency: number,
      band = false,
    ): Layer => {
      const src = ctx.createBufferSource()
      src.buffer = buffer
      src.loop = true
      src.playbackRate.value = rate
      const hp = ctx.createBiquadFilter()
      hp.type = 'highpass'
      hp.frequency.value = highpass
      const filter = ctx.createBiquadFilter()
      filter.type = band ? 'bandpass' : 'lowpass'
      filter.frequency.value = frequency
      filter.Q.value = band ? 1.1 : 0
      const pan = ctx.createStereoPanner()
      const gain = ctx.createGain()
      gain.gain.value = 0
      src.connect(hp).connect(filter).connect(pan).connect(gain).connect(compressor)
      src.start()
      return { gain: gain.gain, frequency: filter.frequency, pan: pan.pan }
    }
    const wind = layer(white, 1, 65, 900)
    const valley = layer(pink, 0.81, 72, 660)
    const breath = layer(pink, 1.14, 340, 1100, true)

    const voice = (name: Clip, level: number): Voice => {
      const panner = ctx.createPanner()
      panner.panningModel = 'HRTF'
      panner.distanceModel = 'inverse'
      panner.refDistance = name === 'bird' || name === 'heartbeat' ? 10 : 1.05
      panner.rolloffFactor = name === 'bird' ? 1 : 0.7
      const gain = ctx.createGain()
      gain.connect(panner).connect(compressor)
      return { buffer: clips[name], gain, panner, level, freeAt: 0 }
    }
    const voices = {
      hand: voice('hand', 0.41),
      foot: voice('foot', 0.46),
      push: voice('push', 0.48),
      slip: voice('slip', 0.4),
      gear: voice('gear', 0.2),
      catch: voice('catch', 0.64),
      finish: voice('finish', 0.39),
      bird: voice('bird', 0.049),
      heartbeat: voice('heartbeat', 0.26),
    }
    return { ctx, master: master.gain, wind, valley, breath, voices }
  }

  private makeNoiseBuffer(ctx: BaseAudioContext, seconds: number, color: 'white' | 'pink'): AudioBuffer {
    const sr = Math.min(48000, ctx.sampleRate)
    const frames = Math.round(sr * seconds)
    const buffer = ctx.createBuffer(color === 'white' ? 2 : 1, frames, sr)
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c)
      for (let i = 0; i < frames; i++) data[i] = (this.rand() * 2 - 1) * 0.8
      if (color === 'pink') {
        let b0 = 0,
          b1 = 0,
          b2 = 0
        for (let i = -Math.min(2400, frames); i < frames; i++) {
          const w = data[i < 0 ? frames + i : i]
          b0 = 0.997 * b0 + 0.029591 * w
          b1 = 0.985 * b1 + 0.032534 * w
          b2 = 0.95 * b2 + 0.048056 * w
          if (i >= 0) data[i] = (b0 + b1 + b2 + 0.25 * w) * 0.42
        }
      }
      let sum = 0
      for (let i = 0; i < frames; i++) sum += data[i]
      const mean = sum / frames
      for (let i = 0; i < frames; i++) data[i] -= mean
    }
    return buffer
  }

  private makeClip(ctx: BaseAudioContext, name: Clip, duration: number): AudioBuffer {
    const sr = Math.min(48000, ctx.sampleRate)
    const buffer = ctx.createBuffer(1, Math.ceil(duration * sr), sr)
    const data = buffer.getChannelData(0)
    const burst = (
      start: number,
      level: number,
      low: number,
      high: number,
      decay: number,
      attack = 0.002,
    ) => {
      const a = 1 - Math.exp((-tau * high) / sr),
        b = 1 - Math.exp((-tau * low) / sr)
      const fade = Math.exp(-1 / (sr * decay))
      let lp = 0,
        bass = 0
      const first = Math.round(start * sr)
      for (let i = first; i < data.length; i++) {
        lp += a * (this.rand() * 2 - 1 - lp)
        bass += b * (lp - bass)
        data[i] += level * (lp - bass) * Math.min(1, (i - first) / (sr * attack))
        level *= fade
      }
    }
    const ring = (start: number, level: number, hz: number, decay: number, drop = 0) => {
      const first = Math.round(start * sr)
      const fade = Math.exp(-1 / (sr * decay)),
        glide = Math.exp(-1 / (sr * 0.02))
      let phase = 0
      for (let i = first; i < data.length; i++) {
        phase += (tau * (hz + drop)) / sr
        data[i] += level * Math.sin(phase) * Math.min(1, (i - first) / (sr * 0.0015))
        level *= fade
        drop *= glide
      }
    }

    switch (name) {
      case 'hand':
        burst(0, 1.7, 150, 1450, 0.024)
        burst(0.003, 0.8, 1200, 6500, 0.035, 0.006)
        burst(0.035, 0.5, 800, 4200, 0.018)
        break
      case 'foot':
        burst(0, 2.5, 125, 1250, 0.029)
        ring(0, 0.25, 90, 0.03, 85)
        burst(0.014, 0.63, 380, 2600, 0.044, 0.009)
        break
      case 'slip':
        burst(0, 1, 350, 5800, 0.053, 0.009)
        burst(0.045, 1.1, 600, 4300, 0.065, 0.03)
        burst(0.108, 0.9, 180, 2900, 0.049, 0.005)
        break
      case 'push':
        burst(0, 2.2, 130, 1450, 0.031)
        burst(0.011, 1, 300, 2900, 0.047, 0.006)
        ring(0, 0.18, 83, 0.034, 45)
        break
      case 'catch':
        burst(0, 1.7, 225, 6800, 0.019)
        ring(0.003, 0.48, 72, 0.067, 91)
        burst(0.018, 1.4, 95, 950, 0.067, 0.007)
        burst(0.048, 0.4, 700, 4300, 0.049, 0.012)
        break
      case 'gear':
        for (const start of [0, 0.031, 0.086]) {
          const hz = this.randRange(1650, 2600)
          burst(start, 0.85, 1100, 7100, 0.005, 0.001)
          ring(start, 0.23, hz, 0.021)
          ring(start, 0.12, hz * 1.73, 0.013)
        }
        break
      case 'finish':
        burst(0, 1.3, 170, 1900, 0.044)
        ring(0, 0.18, 244, 0.092, 8)
        ring(0.024, 0.14, 365, 0.094, 11)
        break
      case 'heartbeat':
        burst(0, 1.7, 46, 270, 0.066, 0.012)
        ring(0.009, 0.58, 64, 0.042, 55)
        burst(0.148, 1.1, 60, 210, 0.048, 0.008)
        ring(0.15, 0.34, 78, 0.032, 32)
        break
      case 'bird':
        for (const [start, length, hz] of [
          [0, 0.13, 1910],
          [0.18, 0.09, 1670],
        ]) {
          let phase = 0
          for (let i = 0; i < length * sr; i++) {
            const x = i / (length * sr),
              env = Math.sin(Math.PI * x)
            phase += (tau * hz * (1 + 0.45 * env + 0.035 * Math.sin(x * 27))) / sr
            data[Math.round(start * sr) + i] = Math.sin(phase) * env * env
          }
        }
        break
    }

    const a = 1 - Math.exp((-tau * 40) / sr)
    let bass = 0,
      peak = 1e-6
    for (let i = 0; i < data.length; i++) {
      bass += a * (data[i] - bass)
      data[i] = (data[i] - bass) * Math.min(1, (data.length - i - 1) / (0.012 * sr))
      peak = Math.max(peak, Math.abs(data[i]))
    }
    for (let i = 0; i < data.length; i++) data[i] /= peak
    return buffer
  }

  private rand(): number {
    let x = this.rngState
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5

    this.rngState = x >>> 0
    return this.rngState / 0x100000000
  }

  private randRange(min: number, max: number): number {
    return min + (max - min) * this.rand()
  }
}
