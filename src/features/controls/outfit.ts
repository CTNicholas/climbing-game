import { tops, trousers, type Character, type Outfit } from '../climber'

const characters: readonly { id: Character; label: string }[] = [
  { id: 'man', label: 'Man' },
  { id: 'woman', label: 'Woman' },
]

function saved(key: string) {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function bind<K extends string, T extends Record<K, string>>(
  chosen: T,
  id: K,
  choices: readonly { id: T[K]; label: string }[],
) {
  const select = document.querySelector<HTMLSelectElement>(`#${id}`)!
  const key = `merced.${id}`
  const value = saved(key)
  for (const choice of choices) {
    select.add(new window.Option(choice.label, choice.id))
    if (choice.id === value) chosen[id] = choice.id
  }
  select.value = chosen[id]
  select.onchange = () => {
    chosen[id] = choices[select.selectedIndex].id
    try {
      window.sessionStorage.setItem(key, chosen[id])
    } catch {
      return
    }
  }
}

export function bindOutfit(): Outfit {
  const outfit: Outfit = { top: tops[0].id, trousers: trousers[0].id }
  bind(outfit, 'top', tops)
  bind(outfit, 'trousers', trousers)
  return outfit
}

export function bindCharacter(): { character: Character } {
  const chosen = { character: characters[0].id }
  bind(chosen, 'character', characters)
  return chosen
}
