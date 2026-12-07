import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ResourceCommitter,
  RollPoolComponent,
  RollPoolValidator,
} from '../system/roll_pool.js'
import { rollPool } from '../system/dice.js'
import { cutFloor, recut, rollNotes, setupRollCard } from '../system/roll_card.js'
import { TrackComponent } from '../system/track_component.js'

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
    const a = actor()
    const [roll, outcome] = await rollPool(pool.dice(a))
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
    const [roll, outcome] = await rollPool(pool.dice(actor()))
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
  globalThis.game = {
    user: { id: 'user' },
    i18n: { localize: (key) => key },
    // the chat is set to a private GM roll
    settings: { get: (scope, key) => scope === 'core' && key === 'messageMode' ? 'gm' : undefined },
  }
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
    create: async (data, options) => { messages.push({ ...data, options }) },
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
    // a sheet roll keeps the privacy picked in the chat
    assert.deepEqual(messages[0].options, { messageMode: 'gm' })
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
        DialogV2: {
          wait: async ({ buttons }) => {
            whileOpen?.()
            return buttons[0].callback(null, { form: { text: { value: ' Updated drive ' } } })
          },
        },
      },
      sheets: { ActorSheetV2: class {} },
      handlebars: { renderTemplate: async () => '' },
    },
    utils: { deepClone: structuredClone },
  }
  globalThis.game = { i18n: { localize: (key) => key } }
  let whileOpen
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
      system: { drives: [{ id: 'drive', text: 'Old drive', track: { value: 0, max: 2 } }] },
      update: (data) => { update = data },
    }
    // a box marked (by a roll card, say) while the edit dialog is open
    whileOpen = () => {
      sheet.actor.system.drives = [{ id: 'drive', text: 'Old drive', track: { value: 1, max: 2 } }]
    }

    await Sheet.DEFAULT_OPTIONS.actions.editPlayerItem.call(sheet, null, { dataset: { itemId: 'aspect' } })
    assert.deepEqual(rendered, { force: true })
    // shared by every actor sheet: Foundry merges the parent's actions
    await Object.getPrototypeOf(Sheet).DEFAULT_OPTIONS.actions.editPlayerSlimItem.call(sheet, null, {
      dataset: { itemId: 'drive', itemType: 'drives' },
    })
    assert.deepEqual(update, {
      'system.drives': [{ id: 'drive', text: 'Updated drive', track: { value: 1, max: 2 } }],
    })
    assert.equal(sheet.actor.system.drives[0].text, 'Old drive')
  } finally {
    Object.assign(globalThis, saved)
  }
})

test('full tracks and spent resources are flagged, unless already picked', () => {
  const a = actor()
  a.items.set('f', { type: 'aspect', system: { track: { value: 3, max: 3 } } })
  a.items.set('i', {
    type: 'temporaryTrack',
    system: { type: 'Ferita', track: { value: 0, max: 3 } },
  })
  a.items.get('r').system.used = true
  const pool = new RollPoolComponent()
  assert.deepEqual(pool.blocked(a), {
    f: 'fullTrack',
    i: 'notBonus',
    r: 'used',
  })
  pool.aspects.push('f')
  assert.deepEqual(pool.blocked(a), { i: 'notBonus', r: 'used' })
  assert.throws(() => {
    pool.aspects.push('i')
    RollPoolValidator.validate(a, pool)
  }, /unavailable/)
})

test('a temporary track is an advantage that loses one box per roll', async () => {
  const a = actor()
  a.items.set('t', {
    id: 't',
    name: 'Well fed',
    type: 'temporaryTrack',
    system: { type: 'Bonus', track: { value: 1, burn: 0, max: 3 } },
  })
  const pool = new RollPoolComponent()
  pool.toggle('aspects', 't')
  pool.toggle('aspects', 'a')
  RollPoolValidator.validate(a, pool)
  assert.deepEqual(await ResourceCommitter.commit(a, pool), ['Well fed'])
  assert.deepEqual(a.updates, ['Item', [{ _id: 't', 'system.track.value': 2 }]])

  a.updates = undefined
  const aspectsOnly = new RollPoolComponent()
  aspectsOnly.toggle('aspects', 'a')
  assert.deepEqual(await ResourceCommitter.commit(a, aspectsOnly), [])
  assert.equal(a.updates, undefined)

  a.items.get('t').system.track.value = 3
  assert.throws(() => RollPoolValidator.validate(a, pool), /unavailable/)
})

test('only active raider ship-part tracks are available on a roll card', () => {
  const a = actor()
  a.items.set('p', {
    id: 'p',
    name: 'Iron hull',
    type: 'shipPart',
    system: { track: { value: 1, burn: 0, max: 3 } },
  })
  const targets = TrackComponent.targets(a)
  assert.deepEqual(targets.find((g) => g.group === 'wildsea.NAVAL.parts').options, [
    { ref: 'shipPart:p', label: 'Iron hull' },
  ])
})

test('quick consecutive marks all count and a full track refuses more', async () => {
  const saved = globalThis.foundry
  globalThis.foundry = { utils: { deepClone: structuredClone } }
  try {
    const mires = [{ id: 'm', text: 'Fear', track: { value: 0, burn: 0, max: 2 } }]
    const a = {
      system: { mires },
      items: new Map(),
      async update(data) {
        // a slow write: a second click would read the old value without the queue
        await new Promise((resolve) => setTimeout(resolve, 5))
        this.system.mires = data['system.mires']
      },
    }
    const target = { itemType: 'mires', itemId: 'm' }
    const results = await Promise.all([
      TrackComponent.mark(a, target, 1),
      TrackComponent.mark(a, target, 1),
      TrackComponent.mark(a, target, 1),
    ])
    assert.deepEqual(results, [true, true, false])
    assert.equal(a.system.mires[0].track.value, 2)
    assert.deepEqual(TrackComponent.targets(a), [])
    assert.equal(await TrackComponent.mark(a, target, -1), true)
    assert.equal(a.system.mires[0].track.value, 1)
    assert.deepEqual(TrackComponent.targets(a)[0].options, [{ ref: 'mires:m', label: 'Fear' }])
  } finally {
    globalThis.foundry = saved
  }
})

test('embedded track updates use one actor update', async () => {
  const saved = globalThis.foundry
  globalThis.foundry = { utils: { deepClone: structuredClone } }
  try {
    const item = {
      id: 'a',
      type: 'aspect',
      name: 'Iron skin',
      system: { track: { value: 0, burn: 0, max: 2 } },
    }
    const a = {
      system: {},
      items: new Map([['a', item]]),
      async updateEmbeddedDocuments(type, updates) {
        this.updated = [type, updates]
        item.system.track = updates[0]['system.track']
      },
    }
    assert.equal(
      await TrackComponent.mark(a, { itemType: 'aspect', itemId: 'a' }, 1),
      true,
    )
    assert.deepEqual(a.updated, [
      'Item',
      [{ _id: 'a', 'system.track': { value: 1, burn: 0, max: 2 } }],
    ])
  } finally {
    globalThis.foundry = saved
  }
})

test('a card read again with another cut recomputes its dice, result and twist', () => {
  const saved = globalThis.game
  globalThis.game = { i18n: { localize: () => 'Cut' } }
  try {
    const outcome = {
      rolled: [6, 5, 5],
      dicePool: { cut: 0 },
      resultText: 'triumph',
      total: 6,
      twist: true,
    }
    const one = recut(outcome, 1)
    assert.deepEqual([one.resultText, one.total, one.twist], ['conflict', 5, true])
    assert.equal(one.dicePool.cut, 1)
    assert.equal(one.displayFormula, '3d6 Cut 1')
    assert.equal(one.dice.filter((die) => die.cut).length, 1)
    // never every die, never below zero
    const most = recut(outcome, 9)
    assert.deepEqual([most.dicePool.cut, most.twist], [2, false])
    assert.equal(recut(outcome, -4).displayFormula, '3d6')
    assert.equal(
      recut({ ...outcome, dicePool: { cut: 1, mireCut: 1 } }, 0).dicePool.cut,
      1,
    )
    assert.equal(
      rollNotes({ parts: ['Spines'], atRisk: true }, 'disaster'),
      'Spines · Cut',
    )
    assert.equal(rollNotes({ parts: ['Spines'], atRisk: true }, 'conflict'), 'Spines')
  } finally {
    globalThis.game = saved
  }
})

test('after the roll only the Firefly may lower the cut below the declared one', () => {
  const saved = globalThis.game
  const flags = {
    declaredCut: 2,
    outcome: { rolled: [6, 5, 5, 4], dicePool: { cut: 2, mireCut: 1 } },
  }
  try {
    globalThis.game = { user: { isGM: false }, i18n: { localize: () => 'Cut' } }
    assert.equal(cutFloor(flags), 2)
    assert.equal(recut(flags.outcome, 0, cutFloor(flags)).dicePool.cut, 2)
    assert.equal(recut(flags.outcome, 3, cutFloor(flags)).dicePool.cut, 3)
    globalThis.game.user.isGM = true
    assert.equal(cutFloor(flags), 1)
    assert.equal(recut(flags.outcome, 0, cutFloor(flags)).dicePool.cut, 1)
    // cards made before the declared cut was kept
    assert.equal(cutFloor({ outcome: flags.outcome }), 1)
  } finally {
    globalThis.game = saved
  }
})

test('a roll-card author can use actions without ChatMessage ownership', async () => {
  const saved = {
    Hooks: globalThis.Hooks,
    foundry: globalThis.foundry,
    fromUuid: globalThis.fromUuid,
  }
  let hook
  let actionListener
  globalThis.Hooks = { on: (_name, callback) => { hook = callback } }
  globalThis.foundry = {
    applications: { handlebars: { renderTemplate: async () => '<footer></footer>' } },
  }
  globalThis.fromUuid = async () => ({
    isOwner: true,
    items: new Map(),
    system: {},
  })
  try {
    setupRollCard()
    const footer = {
      addEventListener: (_name, callback) => { actionListener = callback },
    }
    let actionsAdded = false
    const card = {
      querySelector: (selector) =>
        selector === ':scope > .roll-actions'
          ? actionsAdded ? footer : null
          : footer,
      insertAdjacentHTML() { actionsAdded = true },
    }
    await hook(
      {
        isAuthor: true,
        isOwner: false,
        getFlag: () => ({
          actorUuid: 'Actor.owner',
          outcome: { dicePool: { cut: 0 }, rolled: [4], resultText: 'conflict' },
          notes: { parts: [] },
          adjustable: false,
          resources: [],
          marked: [],
        }),
      },
      { querySelector: () => card },
    )
    assert.equal(typeof actionListener, 'function')
  } finally {
    Object.assign(globalThis, saved)
  }
})
