import type { RopeTeam } from '../partners'
import { pitchChoice, pitchURL } from './launch'

export function bindTeam(team: RopeTeam, notify: (message: string, duration?: number) => void) {
  const section = document.querySelector<HTMLElement>('#team')!
  const launch = document.querySelector<HTMLFieldSetElement>('#launch')!
  const top = document.querySelector<HTMLSelectElement>('#top')!
  const invite = document.querySelector<HTMLButtonElement>('#invite')!
  const leave = document.querySelector<HTMLButtonElement>('#leave')!
  const field = document.querySelector<HTMLInputElement>('#invite-link')!
  const status = document.querySelector<HTMLElement>('#team-status')!
  const { location, history } = window
  const local = ['127.0.0.1', '[::1]', 'localhost'].includes(location.hostname)
  const scope = local ? ' This link works only on this computer.' : ''
  const incoming = new URLSearchParams(location.hash.slice(1)).get('team')
  let last: RopeTeam['state'] = 'solo'

  function render() {
    const { state, seat } = team
    const inactive = state === 'solo' || state === 'failed'
    const pending = seat === null && !inactive
    const sharing = seat === 0 && !!team.invite
    const hash = team.invite ? `#team=${team.invite}` : ''
    if ((hash || (inactive && location.hash.startsWith('#team='))) && hash !== location.hash)
      history.replaceState(history.state, '', location.pathname + location.search + hash)
    launch.disabled = !inactive
    field.hidden = !sharing
    field.value = sharing
      ? pitchURL(new URL(location.pathname + hash, location.origin), pitchChoice()).href
      : ''
    leave.hidden = inactive
    leave.textContent = pending ? 'Cancel' : 'Leave team'
    invite.hidden = seat === 1
    invite.disabled = pending
    invite.textContent = sharing ? 'Copy link' : pending ? 'Connecting…' : 'Invite a friend'
    const kit =
      top.value && top.value !== 'team' ? top.selectedOptions[0].text : seat === 1 ? 'rust' : 'green'
    const messages = {
      solo: '',
      connecting: 'Tying in…',
      waiting: sharing ? `Waiting for a partner.${scope}` : 'Waiting for your partner.',
      paired: `Tied in together. You’re in ${kit}.`,
      reconnecting: 'Reconnecting… You can keep climbing.',
      failed: team.error,
    }
    status.textContent = messages[state]
    if (state !== last) {
      if (state === 'paired' || state === 'reconnecting' || state === 'failed') notify(messages[state], 4)
      if (state === 'waiting' && last === 'paired') notify('Partner disconnected · climbing solo')
      if (state === 'solo') notify('Climbing solo')
    }
    last = state
  }

  invite.onclick = async () => {
    if (!team.invite) return team.start()
    const link = field.value
    try {
      await window.navigator.clipboard.writeText(link)
      if (field.value === link) status.textContent = `Link copied.${scope}`
    } catch {
      if (field.value !== link) return
      field.focus()
      field.select()
      status.textContent = `Copy the selected link to invite your friend.${scope}`
    }
  }
  field.onclick = () => field.select()
  top.addEventListener('change', () => {
    if (team.state === 'paired') render()
  })
  leave.onclick = () => team.leave()
  team.onChange = render
  section.hidden = false
  if (incoming !== null) void team.start(incoming)
  else render()
}
