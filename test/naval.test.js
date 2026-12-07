// Naval rolls and hits mark tracks the same way the sheets do.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TrackComponent } from '../system/track_component.js'

const RATINGS = ['armour', 'seals', 'speed', 'saws', 'stealth', 'tilt']

const ship = () => ({
  uuid: 'ship',
  type: 'ship',
  name: 'Wavebreaker',
  items: new Map(),
  system: {
    ratings: Object.fromEntries(
      RATINGS.map((r) => [r, { value: 0, burn: 0, max: 3 }]),
    ),
  },
  testUserPermission: () => true,
  async update(data) {
    // a slow write, as over the network
    await new Promise((resolve) => setTimeout(resolve, 5))
    // Foundry prepares new data objects after an update: old references go stale
    const ratings = structuredClone(this.system.ratings)
    for (const [key, value] of Object.entries(data))
      Object.assign(ratings[key.replace('system.ratings.', '')], value)
    this.system = { ...this.system, ratings }
  },
})

const globals = (dialog, rolled = [4]) => ({
  foundry: {
    utils: { deepClone: structuredClone },
    applications: {
      api: {
        ApplicationV2: class {},
        HandlebarsApplicationMixin: (base) => base,
        DialogV2: { wait: dialog },
      },
      handlebars: { renderTemplate: async () => '' },
    },
  },
  game: {
    user: { isGM: true, id: 'gm' },
    i18n: { localize: (key) => key },
    settings: { get: () => 'public' },
  },
  ui: { notifications: { warn: () => {}, info: () => {} } },
  CONFIG: { sounds: { dice: '' } },
  ChatMessage: { create: async (data) => data, getSpeaker: () => ({}) },
  Roll: class {
    async evaluate() {
      this.dice = [{ results: rolled.map((result) => ({ result })) }]
      return this
    }
  },
})

const withGlobals = async (values, run) => {
  const saved = Object.fromEntries(Object.keys(values).map((k) => [k, globalThis[k]]))
  Object.assign(globalThis, values)
  try {
    await run()
  } finally {
    Object.assign(globalThis, saved)
  }
}

test('a rating roll from its dialog marks the rating on a conflict', async () => {
  const s = ship()
  await withGlobals(globals(null, [4, 2]), async () => {
    const { rollRating } = await import('../system/naval.js')
    const outcome = await rollRating(s, 'saws', 0)
    assert.equal(outcome.resultText, 'conflict')
    assert.equal(outcome.notes, 'wildsea.QUICKROLL.ratingMarked')
    assert.equal(s.system.ratings.saws.value, 1)
  })
})

test('a rating with no boxes (a negative mod) takes no mark', async () => {
  const s = ship()
  s.system.ratings.speed.max = 0
  await withGlobals(globals(null, [4]), async () => {
    const { rollRating } = await import('../system/naval.js')
    const outcome = await rollRating(s, 'speed', 0)
    assert.equal(outcome.resultText, 'conflict')
    assert.equal(s.system.ratings.speed.value, 0)
  })
})

test('applied damage keeps a mark made while its dialog was open', async () => {
  const target = ship()
  const attacker = { testUserPermission: () => true }
  const flags = { attackerUuid: 'attacker', targetUuid: 'ship', impact: 'total', shipScale: true }
  const message = {
    id: 'm',
    author: { id: 'player' },
    getFlag: () => flags,
    setFlag: async () => {},
  }

  const dialog = async () => {
    // someone marks the armour while the Firefly picks the track
    await TrackComponent.mark(target, { itemType: 'rating', itemId: 'armour' }, 1)
    return { track: 'armour', marks: '1', burn: false }
  }

  await withGlobals(
    { ...globals(dialog), fromUuid: async (uuid) => (uuid === 'ship' ? target : attacker) },
    async () => {
      const { applyAttack } = await import('../system/naval.js')
      await applyAttack(message)
      assert.equal(target.system.ratings.armour.value, 2)
    },
  )
})
