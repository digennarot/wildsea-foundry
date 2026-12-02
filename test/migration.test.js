import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeTrackVisibility } from '../system/migrations.js'

test('track migration preserves settings keys and sets visibility', () => {
  const tracks = {
    first: { id: 'different-id', firefly: true },
    second: { id: 'second', firefly: false },
  }

  normalizeTrackVisibility(tracks)

  assert.deepEqual(tracks, {
    first: { id: 'different-id', firefly: true, visibility: 'secret' },
    second: { id: 'second', firefly: false, visibility: 'open' },
  })
})
