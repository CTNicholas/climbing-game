import { createClient } from '@liveblocks/client'
import type { LinkOptions, LinkState, RopeLink } from './transport'

type Admission = Pick<RopeLink, 'seat' | 'invite'> & {
  room: string
  ticket: string
  local: boolean
  token: string
}

const reloadKey = 'merced:reload'

function reloadTicket() {
  try {
    const ticket = sessionStorage.getItem(reloadKey)
    sessionStorage.removeItem(reloadKey)
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    if (navigation?.type === 'reload') return ticket ?? undefined
  } catch {
    return undefined
  }
}

function request(method: string, ticket?: string, invite?: string) {
  const headers = new Headers()
  if (invite !== undefined) headers.set('X-Rope-Invite', invite)
  if (ticket) headers.set('Authorization', `Bearer ${ticket}`)
  return fetch('/api/partners', {
    method,
    headers,
    keepalive: method === 'DELETE',
    signal: AbortSignal.timeout(12_000),
  })
}

export function validFrame(frame: unknown): frame is number[] {
  if (!Array.isArray(frame) || !frame.length || frame.length > 512) return false
  for (const value of frame) if (!Number.isFinite(value)) return false
  return true
}

export async function connect(options: LinkOptions): Promise<RopeLink> {
  options.onState('connecting')
  try {
    const response = await request('POST', reloadTicket(), options.invite)
    const type = response.headers.get('content-type') ?? ''
    const reason = response.ok ? '' : (await response.text()).trim()
    if (type.includes('text/html') || (response.status === 404 && (!options.invite || !reason)))
      throw Error('Solo server. For invites, run npm run dev:local and open the address it prints.')
    if (!response.ok) throw Error(reason)
    return enter(await response.json(), options)
  } catch (error) {
    options.onFrame(null)
    options.onState('failed')
    throw error
  }
}

function enter(admission: Admission, { onState, onFrame }: LinkOptions): RopeLink {
  const { ticket, room: id, invite, seat, local } = admission
  let initial = admission.token
  const client = createClient({
    baseUrl: local ? location.origin : undefined,
    throttle: 33,
    lostConnectionTimeout: 1000,
    authEndpoint: async () => {
      if (initial) {
        const token = initial
        initial = ''
        return { token }
      }
      const response = await request('PUT', ticket)
      if (response.status >= 500) throw Error('Server unavailable.')
      return response.ok ? response.json() : { error: 'forbidden', reason: 'Seat expired.' }
    },
  })
  const { room, leave } = client.enterRoom<{ frame: number[] | null }>(id, {
    initialPresence: { frame: null },
    autoConnect: false,
  })
  let state: LinkState = 'connecting'
  let closed = false
  let last = performance.now()
  let renewed = Date.now()

  function change(next: LinkState) {
    if (closed || next === state) return
    state = next
    if (next !== 'paired') onFrame(null)
    onState(next)
  }

  function save(event: PageTransitionEvent) {
    if (event.persisted) return
    try {
      sessionStorage.setItem(reloadKey, ticket)
    } catch {
      close()
    }
  }

  function close(failed = false) {
    if (closed) return
    closed = true
    window.removeEventListener('pagehide', save)
    clearInterval(watch)
    clearInterval(heartbeat)
    offStatus()
    offOthers()
    offError()
    leave()
    void request('DELETE', ticket).catch(() => {})
    onFrame(null)
    if (failed) onState('failed')
  }

  const offStatus = room.events.status.subscribe((status) => {
    if (status === 'connected') change('waiting')
    if (status === 'disconnected') close(true)
    if (status === 'reconnecting') {
      last = performance.now()
      room.updatePresence({ frame: null })
      change('reconnecting')
    }
  })
  const offError = client.events.error.subscribe(({ context }) => {
    if (context.type === 'ROOM_CONNECTION_ERROR') close(true)
  })
  const offOthers = room.events.others.subscribe((event) => {
    if (room.getStatus() !== 'connected') return
    if (event.type !== 'update' || event.others.length !== 1 || event.user.id !== `${id}:${1 - seat}`)
      return change('waiting')
    const frame = event.updates.frame
    if (!validFrame(frame)) return change('waiting')
    last = performance.now()
    change('paired')
    onFrame(frame)
  })
  const watch = window.setInterval(() => {
    const idle = performance.now() - last
    if (state === 'paired' && idle > 1000) change('waiting')
    if ((state === 'connecting' || state === 'reconnecting') && idle > 45_000) close(true)
  }, 200)
  const heartbeat = window.setInterval(async () => {
    try {
      if (!(await request('PATCH', ticket)).ok) return close(true)
      renewed = Date.now()
    } catch {
      if (Date.now() - renewed > 60_000) close(true)
    }
  }, 15_000)

  window.addEventListener('pagehide', save)
  room.connect()
  return {
    seat,
    invite,
    send(frame) {
      if (!closed && room.getStatus() === 'connected' && validFrame(frame))
        room.updatePresence({ frame: frame.slice() })
    },
    leave: () => close(),
  }
}
