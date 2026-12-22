import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { bindOutfit } from '../outfit'

function menu(url: string) {
  const dom = new JSDOM(readFileSync(new URL('../../../../index.html', import.meta.url), 'utf8'), { url })
  const { window } = dom
  const { document } = window
  Object.assign(globalThis, { window, document })
  const top = document.querySelector<HTMLSelectElement>('#top')!
  const trousers = document.querySelector<HTMLSelectElement>('#trousers')!
  return { window, top, trousers }
}

test('an unknown saved style falls back to team wool without losing the saved trousers', () => {
  const { window, top, trousers } = menu('http://localhost/')
  window.sessionStorage.setItem('merced.top', 'old')
  window.sessionStorage.setItem('merced.trousers', 'sand')
  const outfit = bindOutfit()
  assert.equal(top.value, 'team')
  assert.equal(trousers.value, 'sand')
  assert.deepEqual(outfit, { top: 'team', trousers: 'sand' })
  window.close()
})

test('clothes still change in a tab that disallows session storage', () => {
  const { window, top, trousers } = menu('about:blank')
  const outfit = bindOutfit()
  assert.equal(top.value, 'team')
  assert.equal(trousers.value, 'indigo')
  top.value = 'glacier'
  top.dispatchEvent(new window.Event('change'))
  trousers.value = 'graphite'
  trousers.dispatchEvent(new window.Event('change'))
  assert.deepEqual(outfit, { top: 'glacier', trousers: 'graphite' })
  window.close()
})
