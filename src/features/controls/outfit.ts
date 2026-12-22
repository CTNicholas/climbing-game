import { tops, trousers, type Outfit } from '../climber'

function saved(key: string) {
  try {
    return window.sessionStorage.getItem(key)
  } catch {
    return null
  }
}

export function bindOutfit(): Outfit {
  const outfit: Outfit = { top: tops[0].id, trousers: trousers[0].id }
  function bind<K extends keyof Outfit>(id: K, choices: readonly { id: Outfit[K]; label: string }[]) {
    const select = document.querySelector<HTMLSelectElement>(`#${id}`)!
    const key = `merced.${id}`
    const value = saved(key)
    for (const choice of choices) {
      select.add(new window.Option(choice.label, choice.id))
      if (choice.id === value) outfit[id] = choice.id
    }
    select.value = outfit[id]
    select.onchange = () => {
      outfit[id] = choices[select.selectedIndex].id
      try {
        window.sessionStorage.setItem(key, outfit[id])
      } catch {
        return
      }
    }
  }
  bind('top', tops)
  bind('trousers', trousers)
  return outfit
}
