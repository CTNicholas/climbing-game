import { clamp } from '../../core/math'
import { starts } from '../climbing'
import { growthDefaults, type Growth, type Stone } from '../rock'
import { pitchChoice } from './launch'

const kinds: (keyof Growth)[] = ['lichen', 'moss', 'grass']

function restore(key: string, settings: Growth[]) {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(key) ?? 'null')
    if (!Array.isArray(saved)) return
    for (const [i, region] of settings.entries()) {
      for (const kind of kinds) {
        const value = saved[i]?.[kind]
        if (Number.isFinite(value)) region[kind] = Math.round(clamp(value) * 100) / 100
      }
    }
  } catch {
    return
  }
}

export function bindGrowth(stone: Pick<Stone, 'setGrowth'>): void {
  const area = document.querySelector<HTMLSelectElement>('#growth-area')!
  const reset = document.querySelector<HTMLButtonElement>('#growth-reset')!
  const controls = kinds.map((kind) => ({
    kind,
    slider: document.querySelector<HTMLInputElement>(`#growth-${kind}`)!,
    label: document.getElementById(`growth-${kind}-value`)!,
  }))
  const { wall, start } = pitchChoice()
  const storageKey = `merced.growth.${wall}`
  const defaults = growthDefaults(wall)
  const settings = growthDefaults(wall)
  restore(storageKey, settings)
  for (const value of starts)
    area.add(new window.Option(value[0].toUpperCase() + value.slice(1).replace('-', ' '), value))
  area.value = start

  const show = () => {
    const i = area.selectedIndex
    for (const { kind, slider, label } of controls) {
      slider.valueAsNumber = settings[i][kind]
      label.textContent = `${Math.round(settings[i][kind] * 100)}%`
      slider.setAttribute('aria-valuetext', label.textContent)
    }
    reset.disabled = kinds.every((kind) => settings[i][kind] === defaults[i][kind])
  }
  const apply = () => {
    show()
    stone.setGrowth(settings)
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(settings))
    } catch {
      return
    }
  }
  area.onchange = show
  for (const { kind, slider } of controls) {
    slider.oninput = () => {
      settings[area.selectedIndex][kind] = slider.valueAsNumber
      apply()
    }
  }
  reset.onclick = () => {
    settings[area.selectedIndex] = { ...defaults[area.selectedIndex] }
    apply()
  }
  show()
  stone.setGrowth(settings)
}
