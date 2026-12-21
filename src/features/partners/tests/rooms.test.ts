import assert from 'node:assert/strict'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Socket } from 'node:net'
import { test } from 'node:test'
import { validFrame } from '../liveblocks'
import { createRooms, partnerServer } from '../server'

test('an opaque invite grants one guest seat, never a room or a host credential', () => {
  const rooms = createRooms()
  const host = rooms.join()
  assert.equal(host.seat, 0)
  assert.match(host.invite, /^[\w-]{32}$/)
  assert.equal(new Set([host.invite, host.room, host.ticket]).size, 3)
  for (const invalid of ['', host.room, host.ticket]) assert.throws(() => rooms.join(invalid), /invite/i)
  assert.throws(() => rooms.touch(host.invite), /expired/i)
  const guest = rooms.join(host.invite)
  assert.equal(guest.room, host.room)
  assert.equal(guest.seat, 1)
  assert.notEqual(guest.ticket, host.ticket)
  assert.throws(() => rooms.join(host.invite), /full/i)
})

test('reload rotates only the resuming seat and rejects replay and cross-room recovery', () => {
  const rooms = createRooms()
  const host = rooms.join()
  const guest = rooms.join(host.invite)
  assert.throws(() => rooms.join(rooms.join().invite, guest.ticket), /invite/i)
  const returned = rooms.join(host.invite, guest.ticket)
  assert.equal(returned.seat, 1)
  assert.notEqual(returned.ticket, guest.ticket)
  assert.throws(() => rooms.join(host.invite, guest.ticket), /expired/i)
  rooms.leave(guest.ticket)
  assert.throws(() => rooms.join(host.invite), /full/i)
  const restored = rooms.join(undefined, host.ticket)
  assert.equal(restored.room, host.room)
  assert.equal(restored.seat, 0)
  assert.equal(restored.invite, host.invite)
  assert.throws(() => rooms.touch(host.ticket), /expired/i)
})

test('guest leave reopens the invite; host leave closes the room once and invalidates both seats', () => {
  const closed: string[] = []
  const rooms = createRooms(Date.now, (room) => closed.push(room))
  const host = rooms.join()
  const guest = rooms.join(host.invite)
  rooms.leave(guest.ticket)
  assert.deepEqual(closed, [])
  assert.throws(() => rooms.touch(guest.ticket), /expired/i)
  const next = rooms.join(host.invite)
  assert.equal(next.seat, 1)
  assert.notEqual(next.ticket, guest.ticket)
  rooms.leave(host.ticket)
  rooms.leave(host.ticket)
  assert.deepEqual(closed, [host.room])
  assert.throws(() => rooms.touch(next.ticket), /expired/i)
  assert.throws(() => rooms.join(host.invite), /expired/i)
})

test('heartbeats keep only their own lease alive and an expired host retires the whole room', () => {
  let now = 0
  const closed: string[] = []
  const rooms = createRooms(
    () => now,
    (room) => closed.push(room),
  )
  const host = rooms.join()
  const guest = rooms.join(host.invite)
  now = 60_000
  rooms.touch(host.ticket)
  now = 89_999
  assert.throws(() => rooms.join(host.invite), /full/i)
  now++
  const replacement = rooms.join(host.invite)
  assert.throws(() => rooms.touch(guest.ticket), /expired/i)
  now = 150_000
  rooms.sweep()
  assert.deepEqual(closed, [host.room])
  assert.throws(() => rooms.touch(replacement.ticket), /expired/i)
})

test('closing rooms does not reset the rolling creation limit', () => {
  let now = 0
  const rooms = createRooms(() => now)
  for (let i = 0; i < 16; i++) rooms.leave(rooms.join().ticket)
  assert.throws(() => rooms.join(), /too many/i)
  now = 60_000
  assert.equal(rooms.join().seat, 0)
})

test('the local socket gate binds an issued token to its room and retires it on leave', () => {
  const rooms = createRooms()
  const host = rooms.join()
  rooms.touch(host.ticket).token = 'issued'
  const socket = new Socket()
  const query = new URLSearchParams({ roomId: host.room, tok: host.ticket })
  assert.equal(rooms.accept(query, socket), false)
  query.set('tok', 'issued')
  query.set('roomId', rooms.join().room)
  assert.equal(rooms.accept(query, socket), false)
  query.set('roomId', host.room)
  assert.equal(rooms.accept(query, socket), true)
  const fresh = new Socket()
  assert.equal(rooms.accept(query, fresh), true)
  assert.ok(socket.destroyed)
  rooms.leave(host.ticket)
  assert.ok(fresh.destroyed)
  assert.equal(rooms.accept(query, socket), false)
})

test('the endpoint rejects missing and cross-origin calls before checking server configuration', async () => {
  const server = partnerServer()
  const host = '127.0.0.1:5173'
  for (const origin of [undefined, 'http://other.test', 'https://127.0.0.1:5173', `http://${host}`]) {
    const req = new IncomingMessage(new Socket())
    req.method = 'POST'
    req.url = '/'
    req.headers = { host, origin }
    const res = new ServerResponse(req)
    await server.handle(req, res)
    assert.equal(res.statusCode, origin === `http://${host}` ? 503 : 403)
    assert.equal(res.getHeader('Cache-Control'), 'no-store')
  }
})

test('only nonempty, dense frames of at most 512 finite numbers cross the link', () => {
  assert.ok(validFrame(new Array(512).fill(-1.25)))
  for (const data of [undefined, null, {}, [], [1, '2'], [NaN], [Infinity], Array(1), Array(513).fill(0)]) {
    assert.equal(validFrame(data), false)
  }
})
