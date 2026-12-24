import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { RopeTeam, type LinkOptions } from '../../partners'
import { pitchChoice } from '../launch'
import { bindOutfit } from '../outfit'
import { bindTeam } from '../team'

const invite = 'abcd'.repeat(8)

function boot(hash = '') {
  const dom = new JSDOM(readFileSync(new URL('../../../../index.html', import.meta.url), 'utf8'), {
    url: `http://localhost:5301/pitch/?inspect${hash}`,
  })
  const { window } = dom
  const { document } = window
  Object.assign(globalThis, { window, document })
  const notices: string[] = []
  const requests: LinkOptions[] = []
  const team = new RopeTeam(async (options) => {
    requests.push(options)
    options.onState('waiting')
    return { seat: options.invite ? 1 : 0, invite, leave: () => {}, send: () => {} }
  })
  bindTeam(team, (msg) => notices.push(msg))
  return {
    dom,
    requests,
    notices,
    team,
    inviteButton: document.querySelector<HTMLButtonElement>('#invite')!,
    leave: document.querySelector<HTMLButtonElement>('#leave')!,
    field: document.querySelector<HTMLInputElement>('#invite-link')!,
    status: document.querySelector('#team-status')!,
  }
}

test('solo never connects; sharing omits debug parameters and selects a copyable link without clipboard access', async () => {
  const { dom, inviteButton, leave, field, status, team, requests } = boot()
  assert.equal(requests.length, 0)
  inviteButton.click()
  await Promise.resolve()
  assert.equal(requests[0].invite, undefined)
  assert.equal(team.seat, 0)
  assert.match(status.textContent, /this computer/i)
  assert.deepEqual(pitchChoice(), { wall: 'rift', start: 'lower-right' })
  assert.equal(field.value, `http://localhost:5301/pitch/?wall=rift#team=${invite}`)
  assert.ok(!field.hidden && field.readOnly && !leave.hidden)
  inviteButton.click()
  await Promise.resolve()
  assert.equal(field.selectionEnd, field.value.length)
  assert.match(status.textContent, /copy/i)
  leave.click()
  assert.equal(team.state, 'solo')
  assert.ok(field.hidden && !field.value)
  assert.equal(dom.window.location.hash, '')
  assert.equal(dom.window.location.search, '?inspect')
  dom.window.close()
})

test('invites retain only the chosen face and starting zone; the wall stays fixed until leaving', async () => {
  const { dom, inviteButton, leave, field } = boot('&dev&wall=pillar&start=upper-left&debug=true')
  const launch = dom.window.document.querySelector<HTMLFieldSetElement>('#launch')!
  inviteButton.click()
  await Promise.resolve()
  assert.equal(field.value, `http://localhost:5301/pitch/?wall=pillar&start=upper-left#team=${invite}`)
  assert.equal(launch.disabled, true)
  leave.click()
  assert.equal(launch.disabled, false)
  assert.equal(dom.window.location.search, '?inspect&dev&wall=pillar&start=upper-left&debug=true')
  dom.window.close()
})

test('unknown walls and invalid start coordinates fall back to Copper Rift in an invitation', async () => {
  const { dom, inviteButton, field } = boot('&wall=unknown&start=9,32')
  inviteButton.click()
  await Promise.resolve()
  assert.deepEqual(pitchChoice(), { wall: 'rift', start: 'lower-right' })
  assert.equal(field.value, `http://localhost:5301/pitch/?wall=rift#team=${invite}`)
  dom.window.close()
})

test('selecting the old Sunward Flake explicitly keeps both players on that slab', async () => {
  const { dom, inviteButton, field } = boot('&wall=sunward&start=lower-left')
  assert.deepEqual(pitchChoice(), { wall: 'sunward', start: 'lower-left' })
  inviteButton.click()
  await Promise.resolve()
  assert.equal(field.value, `http://localhost:5301/pitch/?wall=sunward&start=lower-left#team=${invite}`)
  dom.window.close()
})

test('a Copper Rift invitation brings the other end of the rope to the same level', async () => {
  const { dom, inviteButton, field } = boot('&dev&wall=rift&start=middle-right')
  inviteButton.click()
  await Promise.resolve()
  assert.equal(field.value, `http://localhost:5301/pitch/?wall=rift&start=middle-right#team=${invite}`)
  dom.window.close()
})

test('harder faces retain the selected start in an invite without passing along the developer menu', async () => {
  for (const wall of ['sundial', 'needle', 'switchback', 'glass', 'book', 'seam']) {
    const { dom, inviteButton, field } = boot(`&dev&wall=${wall}&start=upper-right`)
    assert.deepEqual(pitchChoice(), { wall, start: 'upper-right' })
    inviteButton.click()
    await Promise.resolve()
    assert.equal(field.value, `http://localhost:5301/pitch/?wall=${wall}&start=upper-right#team=${invite}`)
    dom.window.close()
  }
})

test('a guest joins once, sees their kit and can leave after a dropped connection', async () => {
  const { dom, notices, requests, inviteButton, leave, field, status } = boot(`#team=${invite}`)
  await Promise.resolve()
  assert.equal(requests[0].invite, invite)
  requests[0].onState('paired')
  assert.match(notices.at(-1)!, /rust/i)
  assert.ok(inviteButton.hidden && field.hidden && !leave.hidden)
  requests[0].onState('reconnecting')
  assert.match(status.textContent, /reconnecting/i)
  leave.click()
  assert.equal(dom.window.location.hash, '')
  assert.equal(requests.length, 1)
  dom.window.close()
})

test('a local clothing preview stays available while paired and never changes the invitation', async () => {
  const { dom, requests, inviteButton, field, status, notices } = boot()
  const outfit = bindOutfit()
  const top = dom.window.document.querySelector<HTMLSelectElement>('#top')!
  top.value = 'glacier'
  top.dispatchEvent(new dom.window.Event('change'))
  inviteButton.click()
  await Promise.resolve()
  requests[0].onState('paired')
  assert.match(notices.at(-1)!, /glacier fleece/i)
  assert.ok(!top.matches(':disabled'))
  top.value = 'team'
  top.dispatchEvent(new dom.window.Event('change'))
  assert.equal(outfit.top, 'team')
  assert.match(status.textContent, /green/i)
  assert.equal(field.value, `http://localhost:5301/pitch/?wall=rift#team=${invite}`)
  assert.equal(requests.length, 1)
  dom.window.close()
})
