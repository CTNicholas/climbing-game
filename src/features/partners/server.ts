import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Socket } from 'node:net'
import { setTimeout as delay } from 'node:timers/promises'
import { Liveblocks } from '@liveblocks/node'
import type { RopeLink } from './transport'

type Lease = Pick<RopeLink, 'seat' | 'invite'> & {
  room: string
  expires: number
  token?: string
  socket?: Socket
}

const random = () => randomBytes(24).toString('base64url')
const lifetime = 90_000

class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export function createRooms(now = Date.now, remove?: (room: string) => void) {
  const leases = new Map<string, Lease>()
  const starts: number[] = []

  function leave(ticket: string) {
    const lease = leases.get(ticket)
    if (!lease) return
    leases.delete(ticket)
    lease.socket?.destroy()
    if (lease.seat === 0) {
      for (const [key, other] of leases) if (other.room === lease.room) leave(key)
      remove?.(lease.room)
    }
  }

  function sweep() {
    const time = now()
    for (const [key, lease] of leases) if (lease.expires <= time) leave(key)
    while (starts[0] <= time - 60_000) starts.shift()
  }

  function touch(ticket: string) {
    sweep()
    const lease = leases.get(ticket)
    if (!lease) throw new Refusal(410, 'Your seat has expired.')
    lease.expires = now() + lifetime
    return lease
  }

  function reserve(room: string, invite: string, seat: 0 | 1) {
    const ticket = random()
    leases.set(ticket, { room, invite, seat, expires: now() + lifetime })
    return { ticket, room, invite, seat }
  }

  function join(invite?: string, resume?: string) {
    sweep()
    if (resume !== undefined) {
      const old = touch(resume)
      if (invite !== undefined && old.invite !== invite) throw new Refusal(403, 'Wrong invite.')
      leases.delete(resume)
      old.socket?.destroy()
      return reserve(old.room, old.invite, old.seat)
    }
    if (invite !== undefined) {
      const team = [...leases.values()].filter((lease) => lease.invite === invite)
      if (!team.length) throw new Refusal(404, 'Invalid or expired invite.')
      if (team.length > 1) throw new Refusal(409, 'This rope team is full.')
      return reserve(team[0].room, invite, 1)
    }
    if (starts.length >= 16 || leases.size >= 64) throw new Refusal(429, 'Too many teams. Try again later.')
    starts.push(now())
    return reserve(`rope:${random()}`, random(), 0)
  }

  function accept(query: URLSearchParams, socket: Socket) {
    sweep()
    const token = query.get('tok')
    const lease = [...leases.values()].find((s) => s.token === token && s.room === query.get('roomId'))
    if (!lease || query.has('pubkey')) return false
    lease.socket?.destroy()
    lease.socket = socket
    return true
  }

  return { join, leave, touch, sweep, accept }
}

function sameOrigin({ headers, socket }: IncomingMessage) {
  const protocol = 'encrypted' in socket && socket.encrypted ? 'https' : 'http'
  return headers.host && headers.origin === `${protocol}://${headers.host}`
}

export function partnerServer(secret?: string, baseUrl?: string) {
  const local = baseUrl !== undefined && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(baseUrl)
  const sdk = secret && (local || baseUrl === undefined) ? new Liveblocks({ secret, baseUrl }) : null
  const rooms = createRooms(Date.now, (id) => {
    void sdk?.deleteRoom(id, { signal: AbortSignal.timeout(5000) }).catch(() => {})
  })

  async function handle(req: IncomingMessage, res: ServerResponse) {
    res.setHeader('Cache-Control', 'no-store')
    let opened: string | undefined
    try {
      if (!sameOrigin(req)) throw new Refusal(403, 'Same origin required.')
      if (!sdk) throw new Refusal(503, 'Invites need npm run dev:local or a configured server.')
      const { method, headers } = req
      if (req.url !== '/' || !method || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method))
        throw new Refusal(405, 'Unsupported operation.')
      const existing = headers.authorization?.replace(/^Bearer /, '')
      if (method === 'DELETE') {
        rooms.leave(existing ?? '')
        return res.writeHead(204).end()
      }
      const grant = method === 'POST' ? rooms.join(headers['x-rope-invite']?.toString(), existing) : null
      opened = grant?.ticket
      const ticket = opened ?? existing ?? ''
      const { room, seat } = rooms.touch(ticket)
      if (method === 'PATCH') return res.writeHead(204).end()
      if (grant && !existing && seat === 0)
        await sdk.createRoom(room, { defaultAccesses: [] }, { signal: AbortSignal.timeout(5000) })
      const session = sdk.prepareSession(`${room}:${seat}`)
      session.allow(room, ['*:read', 'room:presence:write', 'storage:none', 'comments:none', 'feeds:none'])
      const result = await Promise.race([session.authorize(), delay(5000, null, { ref: false })])
      if (result?.status !== 200) throw Error()
      const { token } = JSON.parse(result.body)
      if (!token || typeof token !== 'string') throw Error()
      rooms.touch(ticket).token = token
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ ...grant, local, token }))
    } catch (error) {
      if (opened) rooms.leave(opened)
      const failure = error instanceof Refusal ? error : new Refusal(503, 'Could not reach Liveblocks.')
      res.writeHead(failure.status).end(failure.message)
    }
  }

  function upgrade(req: IncomingMessage) {
    return local && sameOrigin(req) && rooms.accept(new URL(req.url!, baseUrl).searchParams, req.socket)
  }

  return { handle, upgrade, sweep: rooms.sweep, target: local ? baseUrl : undefined }
}
