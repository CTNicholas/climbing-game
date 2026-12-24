import { starts, type Start } from '../climbing'
import type { Granite } from '../rock'

type Choice = { wall: Granite['face']; start: Start }

const faces: Choice['wall'][] = [
  'rift',
  'sundial',
  'needle',
  'switchback',
  'glass',
  'book',
  'seam',
  'pillar',
  'sunward',
]

function face(value: string | null): Choice['wall'] {
  return faces.find((id) => id === value) ?? 'rift'
}

export function pitchChoice(): Choice {
  const query = new URLSearchParams(window.location.search)
  const start = query.get('start')
  return {
    wall: face(query.get('wall')),
    start: starts.find((id) => id === start) ?? 'lower-right',
  }
}

export function pitchURL(url: URL, { wall, start }: Choice) {
  const params = url.searchParams
  params.set('wall', wall)
  if (start === 'lower-right') params.delete('start')
  else params.set('start', start)
  return url
}

export function bindLaunch(restart: () => void) {
  const wall = document.querySelector<HTMLSelectElement>('#wall')!
  const group = document.getElementById('starts')!
  const inputs = starts.map((value) => {
    const label = document.createElement('label')
    const radio = document.createElement('input')
    radio.type = 'radio'
    radio.name = 'start'
    radio.value = value
    label.append(radio, value[0].toUpperCase() + value.slice(1).replace('-', ' '))
    group.append(label)
    return { radio, value }
  })
  const sync = () => {
    const current = pitchChoice()
    wall.value = current.wall
    for (const { radio, value } of inputs) radio.checked = value === current.start
  }
  sync()
  document.getElementById('route')!.textContent = wall.selectedOptions[0].text
  document.getElementById('start-here')!.onclick = () => {
    const next: Choice = {
      wall: face(wall.value),
      start: inputs.find(({ radio }) => radio.checked)!.value,
    }
    const url = pitchURL(new URL(window.location.href), next)
    url.searchParams.delete('dev')
    if (next.wall !== pitchChoice().wall) {
      window.location.assign(url)
      return
    }
    window.history.replaceState(window.history.state, '', url)
    restart()
  }
  return sync
}
