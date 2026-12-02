import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RollPoolComponent, RollPoolValidator, WildseaDiceEngine } from '../system/roll_pool.js'

const actor = () => {
  const items = new Map([
    ['a', { name: 'Aspect', type: 'aspect', system: { track: { value: 1, max: 3 } } }],
    ['r', { name: 'Whisper', type: 'resource', system: { used: false } }],
    ['s', { name: 'Salvage', type: 'resource', system: { used: false } }],
  ])
  return {
    isOwner: true,
    system: {
      edges: { grace: 1 },
      skills: { brace: 2 },
      ratings: { speed: { max: 3, value: 1 } },
    },
    items,
    async updateEmbeddedDocuments(type, updates) {
      this.updates = [type, updates]
    },
  }
}

test('sheet pool totals selected ranks and caps all advantage sources together', () => {
  const a = actor()
  const pool = new RollPoolComponent()
  pool.edge = 'grace'
  pool.skill = { type: 'skills', key: 'brace' }
  pool.toggle('aspects', 'a')
  pool.adjustAdvantage(1)
  assert.equal(pool.total(a), 5)
  assert.throws(() => pool.toggle('resources', 'r'), /bonusLimit/)
  pool.toggle('aspects', 'a')
  pool.toggle('resources', 'r')
  assert.equal(pool.total(a), 5)
  const copy = pool.clone()
  pool.toggle('resources', 'r')
  assert.deepEqual(copy.resources, ['r'])
})

test('sheet pools use remaining ship rating boxes and a presence die', () => {
  const pool = new RollPoolComponent()
  pool.selectRating('speed')
  assert.equal(pool.total(actor()), 2)
  pool.selectRating('speed')
  assert.equal(pool.rating, '')
  pool.presence = 'sight'
  assert.equal(pool.total(actor()), 1)
})

test('a base track roll leaves out edge, skill and advantage', () => {
  const a = actor()
  const pool = new RollPoolComponent()
  pool.edge = 'grace'
  pool.skill = { type: 'skills', key: 'brace' }
  pool.toggle('aspects', 'a')
  pool.selectRating('speed')
  assert.deepEqual([pool.edge, pool.skill, pool.bonuses], ['', null, 0])
  assert.equal(pool.total(a), 2)
  // picking advantage again leaves the base track roll
  pool.toggle('aspects', 'a')
  assert.equal(pool.rating, '')
  assert.equal(pool.total(a), 1)
})

test('acting against a mire cuts as many dice as it has marked boxes', () => {
  const a = actor()
  a.system.mires = [
    { id: 'm1', text: 'Vertigo', track: { value: 2, burn: 0, max: 2 } },
    { id: 'm2', text: 'Fear', track: { value: 0, burn: 0, max: 2 } },
  ]
  const pool = new RollPoolComponent()
  pool.edge = 'grace'
  pool.skill = { type: 'skills', key: 'brace' }
  pool.cut = 1
  assert.equal(pool.dice(a).cut, 1)
  pool.mire = 'm1'
  assert.equal(pool.dice(a).cut, 3)
  pool.mire = 'm2'
  assert.equal(pool.dice(a).cut, 1)
  pool.mire = 'gone'
  assert.equal(pool.dice(a).cut, 1)
})

test('a pool never passes six dice', () => {
  const a = actor()
  a.system.ratings.speed = { max: 8, value: 0 }
  const pool = new RollPoolComponent()
  pool.selectRating('speed')
  assert.equal(pool.total(a), 6)
  assert.equal(pool.dice(a).ratingDice, 6)
})

test('roll pool validation rejects unavailable selections without consuming resources', () => {
  const a = actor()
  const pool = new RollPoolComponent()
  pool.toggle('aspects', 'a')
  pool.toggle('resources', 'r')
  assert.equal(RollPoolValidator.validate(a, pool), undefined)
  assert.equal(a.items.get('a').system.track.value, 1)
  assert.equal(a.items.get('r').system.used, false)

  a.items.get('r').system.used = true
  assert.throws(() => RollPoolValidator.validate(a, pool), /unavailable/)
  assert.equal(a.updates, undefined)
  a.items.get('r').system.used = false
  a.items.get('a').system.track.value = 3
  assert.throws(() => RollPoolValidator.validate(a, pool), /unavailable/)
  assert.equal(a.updates, undefined)
  a.isOwner = false
  assert.throws(() => RollPoolValidator.validate(a, pool), /notOwner/)
})

test('a hazard aspect without a stored track is full after three marks', () => {
  const a = actor()
  a.type = 'hazard'
  a.items.set('h', {
    name: 'Spines',
    type: 'attribute',
    system: { type: 'aspect', track: { value: 2, burn: 0, max: 0 } },
  })
  const pool = new RollPoolComponent()
  pool.toggle('aspects', 'h')
  assert.equal(RollPoolValidator.validate(a, pool), undefined)
  a.items.get('h').system.track.value = 3
  assert.throws(() => RollPoolValidator.validate(a, pool), /unavailable/)
})

test('sheet engine uses the existing native roll and cut resolution', async () => {
  const previousRoll = globalThis.Roll
  const previousGame = globalThis.game
  globalThis.game = { i18n: { localize: () => 'Cut' } }
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula }
    async evaluate() {
      this.dice = [{ results: [6, 5, 5].map((result) => ({ result })) }]
      return this
    }
  }
  try {
    const pool = new RollPoolComponent()
    pool.edge = 'grace'
    pool.skill = { type: 'skills', key: 'brace' }
    pool.cut = 1
    const [roll, outcome] = await WildseaDiceEngine.roll(pool, actor())
    assert.equal(roll.formula, '3d6dh1kh')
    assert.equal(outcome.resultText, 'conflict')
    assert.equal(outcome.total, 5)
    assert.equal(outcome.twist, true)
    assert.equal(outcome.dice.filter((die) => die.cut).length, 1)
  } finally {
    globalThis.Roll = previousRoll
    globalThis.game = previousGame
  }
})

test('a cut of the whole pool rolls one die, and only a triumph drops to a conflict', async () => {
  const previous = { game: globalThis.game, Roll: globalThis.Roll }
  globalThis.game = { i18n: { localize: () => 'Cut' } }
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula }
    async evaluate() {
      this.dice = [{ results: [{ result: 5 }] }]
      return this
    }
  }
  try {
    const pool = new RollPoolComponent()
    pool.skill = { type: 'skills', key: 'brace' }
    pool.cut = 2
    const [roll, outcome] = await WildseaDiceEngine.roll(pool, actor())
    assert.equal(roll.formula, '1d6kh')
    assert.equal(outcome.resultText, 'conflict')
    assert.equal(outcome.dice.length, 1)
    assert.equal(outcome.dice[0].cut, false)
    assert.match(outcome.displayFormula, /=> 1d6/)
  } finally {
    Object.assign(globalThis, previous)
  }
})

test('sheet actions select a suggested edge and shift-roll without consuming the tray', async () => {
  const saved = {
    foundry: globalThis.foundry,
    game: globalThis.game,
    Roll: globalThis.Roll,
    ChatMessage: globalThis.ChatMessage,
    CONFIG: globalThis.CONFIG,
    ui: globalThis.ui,
  }
  const messages = []
  globalThis.foundry = { applications: {
    api: { HandlebarsApplicationMixin: (Base) => Base },
    sheets: { ActorSheetV2: class { async render() {} } },
    handlebars: { renderTemplate: async (_path, data) => JSON.stringify(data) },
  } }
  globalThis.game = { user: { id: 'user' }, i18n: { localize: (key) => key } }
  globalThis.CONFIG = { sounds: { dice: 'dice' } }
  globalThis.ui = { notifications: { error: (message) => { throw new Error(message) } } }
  globalThis.Roll = class {
    constructor(formula) { this.formula = formula }
    async evaluate() {
      this.dice = [{ results: [6, 5, 4].map((result) => ({ result })) }]
      return this
    }
  }
  globalThis.ChatMessage = {
    getSpeaker: ({ actor: speaker }) => ({ actor: speaker }),
    create: async (data) => { messages.push(data) },
  }
  try {
    const { default: Sheet } = await import('../system/sheets/actor.js')
    const sheet = new Sheet()
    sheet.actor = actor()
    const target = { dataset: { type: 'skill', value: 'brace' } }
    await sheet.pickRollSkill({ shiftKey: false }, target)
    assert.equal(sheet.rollPool.edge, 'grace')
    sheet.rollPool.toggle('resources', 'r')
    await sheet.pickRollSkill({ shiftKey: true }, target)
    assert.equal(messages.length, 1)
    assert.equal(messages[0].rolls[0].formula, '3d6kh')
    assert.deepEqual(sheet.rollPool.resources, ['r'])
    assert.equal(sheet.actor.updates, undefined)
    await sheet.executeSheetRoll(sheet.rollPool)
    assert.equal(messages.length, 2)
    assert.equal(sheet.actor.items.get('r').system.used, false)
    assert.deepEqual(sheet.rollPool.resources, [])
  } finally {
    Object.assign(globalThis, saved)
  }
})

test('player edit actions open embedded items and save narrative entries', async () => {
  const saved = { foundry: globalThis.foundry, game: globalThis.game }
  globalThis.foundry = {
    applications: {
      api: {
        HandlebarsApplicationMixin: (Base) => Base,
        DialogV2: { wait: async ({ buttons }) => buttons[0].callback(null, { form: { text: { value: ' Updated drive ' } } }) },
      },
      sheets: { ActorSheetV2: class {} },
      handlebars: { renderTemplate: async () => '' },
    },
    utils: { deepClone: structuredClone },
  }
  globalThis.game = { i18n: { localize: (key) => key } }
  try {
    const { default: Sheet } = await import('../system/sheets/player.js')
    const sheet = new Sheet()
    const base = Object.getPrototypeOf(Sheet.prototype)
    const prepareContext = base._prepareContext
    try {
      base._prepareContext = async () => ({ system: {} })
      sheet.actor = {
        system: { milestones: [] },
        itemTypes: { resource: [], aspect: [], temporaryTrack: [] },
      }
      sheet.tabGroups.primary = 'temporaryTracks'
      const context = await sheet._prepareContext({})
      assert.equal(context.tabs.temporaryTracks, 'active')
      assert.equal(context.tabs.resources, '')
      assert.equal(context.tabs.skills, '')
    } finally {
      base._prepareContext = prepareContext
    }
    let rendered
    let update
    sheet.actor = {
      items: new Map([['aspect', { sheet: { render: (options) => { rendered = options } } }]]),
      system: { drives: [{ id: 'drive', text: 'Old drive' }] },
      update: (data) => { update = data },
    }

    await Sheet.DEFAULT_OPTIONS.actions.editPlayerItem.call(sheet, null, { dataset: { itemId: 'aspect' } })
    assert.deepEqual(rendered, { force: true })
    await Sheet.DEFAULT_OPTIONS.actions.editPlayerSlimItem.call(sheet, null, {
      dataset: { itemId: 'drive', itemType: 'drives' },
    })
    assert.deepEqual(update, { 'system.drives': [{ id: 'drive', text: 'Updated drive' }] })
    assert.equal(sheet.actor.system.drives[0].text, 'Old drive')
  } finally {
    Object.assign(globalThis, saved)
  }
})
