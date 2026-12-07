// Chat cards any player can forge: the checks that keep a player from using
// someone else's actor.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const withGlobals = async (globals, run) => {
  const saved = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]))
  Object.assign(globalThis, globals)
  try {
    await run()
  } finally {
    Object.assign(globalThis, saved)
  }
}

const apiStub = {
  applications: {
    api: { ApplicationV2: class {}, HandlebarsApplicationMixin: (base) => base },
  },
}

test('a naval attack card is applied only when its author owns the attacker', async () => {
  const warnings = []
  const looked = []
  const owners = new Set(['owner'])
  const attacker = {
    testUserPermission: (user) => owners.has(user.id),
  }
  const message = (author) => ({
    id: `m-${author.id}`,
    author,
    getFlag: () => ({ attackerUuid: 'attacker', targetUuid: 'target', applied: false }),
  })

  await withGlobals(
    {
      foundry: apiStub,
      game: { user: { isGM: true }, i18n: { localize: (key) => key } },
      ui: { notifications: { warn: (text) => warnings.push(text) } },
      fromUuid: async (uuid) => {
        looked.push(uuid)
        return uuid === 'attacker' ? attacker : null
      },
    },
    async () => {
      const { applyAttack } = await import('../system/naval.js')

      await applyAttack(message({ id: 'intruder' }))
      assert.deepEqual(warnings, ['wildsea.NAVAL.notOwner'])
      assert.deepEqual(looked, ['attacker'])

      // the owner gets past the check and reaches the target
      warnings.length = 0
      looked.length = 0
      await applyAttack(message({ id: 'owner' }))
      assert.deepEqual(warnings, ['wildsea.NAVAL.targetMissing'])
      assert.deepEqual(looked, ['attacker', 'target'])

      // players never apply damage
      looked.length = 0
      globalThis.game.user.isGM = false
      await applyAttack(message({ id: 'owner' }))
      assert.deepEqual(looked, [])
    },
  )
})

test('a focus hijack request is applied only when its author owns the actor', async () => {
  const sent = []
  const sets = []
  const deleted = []
  const owners = new Set(['owner'])
  const actor = {
    id: 'a1',
    name: 'Mallow',
    testUserPermission: (user) => owners.has(user.id),
  }
  const request = (author) => ({
    author,
    getFlag: () => ({ actorId: 'a1' }),
    delete: async () => deleted.push(author.id),
  })

  await withGlobals(
    {
      foundry: apiStub,
      Handlebars: { escapeExpression: (text) => text },
      game: {
        users: { activeGM: { isSelf: true } },
        actors: { get: (id) => (id === 'a1' ? actor : null) },
        settings: { set: async (_scope, _key, value) => sets.push(value) },
        i18n: { localize: (key) => key },
      },
      ui: { notifications: { error() {} } },
      ChatMessage: {
        getSpeaker: () => ({}),
        create: async (data) => sent.push(data),
      },
    },
    async () => {
      const { applyHijack } = await import('../system/applications/focus/index.js')

      await applyHijack(request({ id: 'intruder' }))
      assert.deepEqual(sets, [])
      assert.deepEqual(sent.map((m) => m.whisper), [['intruder']])
      assert.deepEqual(deleted, ['intruder'])

      await applyHijack(request({ id: 'owner' }))
      assert.deepEqual(sets, [{ actorId: 'a1' }])
      assert.deepEqual(deleted, ['intruder', 'owner'])
    },
  )
})
