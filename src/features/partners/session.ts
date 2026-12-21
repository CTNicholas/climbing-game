import { decode, encode, interpolate, type Snapshot } from './frames'
import type { LinkOptions, LinkState, RopeLink } from './transport'

export type Connector = (options: LinkOptions) => Promise<RopeLink>
const liveblocks: Connector = async (options) => (await import('./liveblocks')).connect(options)

export class RopeTeam {
  private link: RopeLink | null = null
  private generation = 0
  private target: Snapshot | null = null
  private partner: Snapshot | null = null
  private loadUntil = 0
  private nextSend = 0
  state: 'solo' | LinkState = 'solo'
  error = ''
  onChange?: () => void

  constructor(private readonly connect: Connector = liveblocks) {}

  get seat() {
    return this.link?.seat ?? null
  }

  get invite() {
    return this.link?.invite
  }

  private change(state: RopeTeam['state']) {
    this.state = state
    if (state !== 'paired') this.partner = this.target = null
    this.nextSend = 0
    this.onChange?.()
  }

  private end(message: string) {
    this.generation++
    this.link?.leave()
    this.link = null
    this.error = message
    this.change(message ? 'failed' : 'solo')
  }

  leave() {
    this.end('')
  }

  async start(invite?: string) {
    if (this.state !== 'solo' && this.state !== 'failed') return
    if (invite !== undefined && !/^[\w-]{32}$/.test(invite)) return this.end('Invalid invite.')
    const id = ++this.generation
    this.error = ''
    this.change('connecting')
    let failed = false
    try {
      const link = await this.connect({
        invite,
        onState: (state) => {
          if (id !== this.generation) return
          if (state === 'failed') {
            failed = true
            if (this.link) this.end('Rope team closed. You can keep climbing solo.')
          } else if (this.state !== state) this.change(state)
        },
        onFrame: (frame) => {
          if (id !== this.generation || this.state !== 'paired') return
          this.target = frame && decode(frame)
          if (!this.target) this.partner = null
          else this.loadUntil = performance.now() + 1000
        },
      })
      if (id !== this.generation) return link.leave()
      this.link = link
      if (failed) return this.end('Could not join the rope team.')
      this.onChange?.()
    } catch (error) {
      if (id !== this.generation) return
      const message = error instanceof Error && error.message.length < 120 ? error.message : ''
      this.end(message || 'Could not join the rope team. Try again.')
    }
  }

  advance(dt: number) {
    if (!this.target || !this.link) return null
    if (this.target.load && performance.now() > this.loadUntil) this.target.load = 0
    if (this.partner && this.partner !== this.target) interpolate(this.partner, this.target, dt)
    else this.partner = this.target
    return this.partner
  }

  publish(now: number, read: () => Snapshot, paused = false) {
    if (!this.link || (this.state !== 'waiting' && this.state !== 'paired') || now < this.nextSend) return
    this.nextSend = now + (paused ? 220 : 33)
    this.link.send(encode(read()))
  }
}
