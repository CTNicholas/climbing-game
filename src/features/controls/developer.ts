import type { Pose } from '../../core/rig'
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
  private fatigue = document.querySelector<HTMLMeterElement>('#fatigue')!
  private percentage = document.getElementById('fatigue-value')!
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

  update(pose: Pose) {
    if (this.panel.hidden) return
    const rate = Math.round(pose.breathRate)
    if (rate !== this.lastRate) {
      this.lastRate = rate
      this.rate.textContent = `${rate} breaths/min`
    }
    let peak = 0
    for (const limb of pose.limbs) peak = Math.max(peak, limb.fatigue)
    const value = Math.round(peak * 100)
    if (value === this.fatigue.value) return
    this.fatigue.value = value
    this.percentage.textContent = `${value}%`
  }
}
