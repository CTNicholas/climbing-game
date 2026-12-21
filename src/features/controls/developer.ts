import { bindLaunch } from './launch'

export type Clock = {
  readonly minutes: number
  setTime(minutes: number): void
}

const pair = (n: number) => String(n).padStart(2, '0')

export class DeveloperMenu {
  private panel = document.getElementById('developer')!
  private slider = document.querySelector<HTMLInputElement>('#daytime')!
  private rate = document.getElementById('breathing')!
  private lastRate = 0
  private syncLaunch: () => void

  constructor(
    clock: Clock,
    private canvas: HTMLCanvasElement,
    restart: () => void,
  ) {
    this.syncLaunch = bindLaunch(() => {
      restart()
      this.toggle()
    })
    const initial = clock.minutes
    const display = document.getElementById('clock')!
    const reset = document.querySelector<HTMLButtonElement>('#golden')!
    const show = () => {
      const minutes = clock.minutes
      const text = `${pair(Math.floor(minutes / 60))}:${pair(minutes % 60)}`
      this.slider.valueAsNumber = minutes
      this.slider.setAttribute('aria-valuetext', text)
      display.textContent = text
      reset.disabled = minutes === initial
    }
    this.slider.oninput = () => {
      clock.setTime(this.slider.valueAsNumber)
      show()
    }
    reset.onclick = () => {
      clock.setTime(initial)
      show()
      this.slider.focus()
    }
    document.getElementById('dev-close')!.onclick = () => this.toggle()
    show()
    if (new URLSearchParams(window.location.search).has('dev')) this.toggle()
  }

  private toggle() {
    this.panel.hidden = !this.panel.hidden
    if (this.panel.hidden) this.canvas.focus()
    else {
      this.syncLaunch()
      this.slider.focus()
    }
  }

  key(e: KeyboardEvent) {
    if (e.code === 'Backquote' || e.code === 'F2' || (e.key === 'Escape' && !this.panel.hidden)) {
      e.preventDefault()
      if (!e.repeat) this.toggle()
      return true
    }
    return (
      !this.panel.hidden &&
      this.panel.contains(document.activeElement) &&
      (document.activeElement?.tagName === 'SELECT' ||
        e.code.startsWith('Arrow') ||
        e.code === 'Space' ||
        e.code === 'Tab')
    )
  }

  update(rate: number) {
    if (this.lastRate === Math.round(rate)) return
    this.lastRate = Math.round(rate)
    this.rate.textContent = `${this.lastRate} breaths/min`
  }
}
