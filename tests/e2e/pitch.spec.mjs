import { execFileSync } from 'node:child_process'
import test from 'node:test'

test('play a pitch twice, fall, re-grip, mute, pause and reset through browser inputs', () => {
  execFileSync(process.execPath, ['tools/playtest.mjs', process.env.PITCH_URL], { stdio: 'inherit' })
})
