export type RopeLink = {
  seat: 0 | 1
  invite: string
  send(frame: number[]): void
  leave(): void
}

export type LinkState = 'connecting' | 'waiting' | 'paired' | 'reconnecting' | 'failed'

export type LinkOptions = {
  invite?: string
  onFrame: (frame: number[] | null) => void
  onState: (state: LinkState) => void
}
