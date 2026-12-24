import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { bindCharacter, bindOutfit } from '../outfit'

function menu(url: string) {
  const dom = new JSDOM(readFileSync(new URL('../../../../index.html', import.meta.url), 'utf8'), { url })
  const { window } = dom
  const { document } = window
  Object.assign(globalThis, { window, document })
  const character = document.querySelector<HTMLSelectElement>('#character')!
  const top = document.querySelector<HTMLSelectElement>('#top')!
  const trousers = document.querySelector<HTMLSelectElement>('#trousers')!
  return { window, character, top, trousers }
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

test('the climber starts as a man, switches live to a woman and the same tab restores her on another wall', () => {
  const { window, character, trousers } = menu('http://localhost/')
  const outfit = bindOutfit()
  const chosen = bindCharacter()
  assert.equal(character.labels[0].textContent, 'Character')
  assert.deepEqual(
    Array.from(character.options, (option) => option.text),
    ['Man', 'Woman'],
  )
  assert.equal(character.value, 'man')
  assert.deepEqual(chosen, { character: 'man' })
  trousers.value = 'lichen'
  trousers.dispatchEvent(new window.Event('change'))
  character.value = 'woman'
  character.dispatchEvent(new window.Event('change'))
  assert.deepEqual(chosen, { character: 'woman' })
  assert.deepEqual(outfit, { top: 'team', trousers: 'lichen' })
  const saved = { ...window.sessionStorage }
  window.close()

  const next = menu('http://localhost/?wall=pillar')
  Object.assign(next.window.sessionStorage, saved)
  assert.deepEqual(bindCharacter(), { character: 'woman' })
  assert.equal(next.character.value, 'woman')
  assert.deepEqual(bindOutfit(), { top: 'team', trousers: 'lichen' })
  next.window.close()
})

test('an unknown saved character falls back to the man without losing the saved clothes', () => {
  const { window, character } = menu('http://localhost/')
  window.sessionStorage.setItem('merced.character', 'bear')
  window.sessionStorage.setItem('merced.top', 'oat')
  assert.deepEqual(bindCharacter(), { character: 'man' })
  assert.equal(character.value, 'man')
  assert.deepEqual(bindOutfit(), { top: 'oat', trousers: 'indigo' })
  window.close()
})

test('the character still switches both ways in a tab that disallows session storage', () => {
  const { window, character } = menu('about:blank')
  const chosen = bindCharacter()
  for (const id of ['woman', 'man']) {
    character.value = id
    character.dispatchEvent(new window.Event('change'))
    assert.deepEqual(chosen, { character: id })
  }
  window.close()
})
