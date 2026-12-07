// Data models against Foundry's own field classes: `node --test test/`.
// Needs a local Foundry install (FOUNDRY_APP = its resources/app folder);
// skipped without one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const app =
  process.env.FOUNDRY_APP ??
  `${process.env.LOCALAPPDATA}/Programs/Foundry Virtual Tabletop/resources/app`
const skip = !existsSync(`${app}/common/data/fields.mjs`) && 'no Foundry install'

let M = {}
let CharacterDraftModel
if (!skip) {
  const core = (p) => import(pathToFileURL(`${app}/common/${p}`).href)
  await core('primitives/_module.mjs') // Array#filterJoin & co., used by core
  globalThis.CONFIG = {}
  globalThis.foundry = {
    data: { fields: await core('data/fields.mjs') },
    abstract: {
      DataModel: (await core('abstract/data.mjs')).default,
      TypeDataModel: (await core('abstract/type-data.mjs')).default,
    },
  }
  M = await import('../system/data/models.js')
  const draftModel = await import('../system/data/character-draft.js')
  CharacterDraftModel = draftModel.CharacterDraftModel
}

test('a new player gets every rank, Low Sour at 3', { skip }, () => {
  const p = new M.PlayerModel({})
  assert.equal(p.languages.lowSour, 3)
  assert.equal(p.skills.wavewalk, 0)
  assert.equal(p.appearance, '')
  assert.deepEqual(p.drives, [])
})

test('player data models clamp edges and skill or language ranks to legal maxima', { skip }, () => {
  const p = new M.PlayerModel({
    edges: { grace: 3 },
    skills: { brace: 5 },
    languages: { lowSour: 5 },
  })
  assert.equal(p.edges.grace, 1)
  assert.equal(p.skills.brace, 3)
  assert.equal(p.languages.lowSour, 3)
})

test('a character draft blocks allocations beyond each starting budget', { skip }, () => {
  const draft = new CharacterDraftModel()
  for (const edge of ['grace', 'iron', 'instinct'])
    assert.equal(draft.adjustRank('edges', edge, 1), true)
  assert.equal(draft.adjustRank('edges', 'sharps', 1), false)

  for (const skill of ['brace', 'break', 'concoct', 'cook']) {
    assert.equal(draft.adjustRank('skills', skill, 1), true)
    assert.equal(draft.adjustRank('skills', skill, 1), true)
  }
  assert.equal(draft.rankSpent, 8)
  assert.equal(draft.adjustRank('languages', 'cthonic', 1), false)
  assert.equal(draft.adjustRank('languages', 'lowSour', -1), false)
})

test('a Novice cannot start a language above rank 2, a Wolf of the Wildsea can reach 3', { skip }, () => {
  const novice = new CharacterDraftModel()
  assert.equal(novice.adjustRank('languages', 'cthonic', 1), true)
  assert.equal(novice.adjustRank('languages', 'cthonic', 1), true)
  assert.equal(novice.adjustRank('languages', 'cthonic', 1), false)

  const wolf = new CharacterDraftModel({ mode: 'veteran' })
  for (let rank = 0; rank < 3; rank++)
    assert.equal(wolf.adjustRank('languages', 'cthonic', 1), true)
  assert.equal(wolf.languages.cthonic, 3)

  const illegal = new CharacterDraftModel()
  illegal.updateSource({ languages: { ...illegal.languages, saprekk: 3 } })
  const registry = {
    backgroundFor: () => null,
    aspectOptions: () => [],
    resourceOptions: () => [],
    driveOptions: () => [],
  }
  assert.ok(illegal.validateDraft(registry).includes('ranks'))
})

test('a draft requires the free third rank in Low Sour', { skip }, () => {
  const draft = new CharacterDraftModel()
  draft.updateSource({ languages: { ...draft.languages, lowSour: 2 } })
  assert.equal(draft.rankSpent, 0)
  assert.ok(
    draft
      .validateDraft({
        backgroundFor: () => null,
        aspectOptions: () => [],
        resourceOptions: () => [],
        driveOptions: () => [],
      })
      .includes('ranks'),
  )
})

test('the old "conconct" skill moves to concoct', { skip }, () => {
  const p = new M.PlayerModel({ skills: { conconct: 2 } })
  assert.equal(p.skills.concoct, 2)
  assert.equal('conconct' in p.toObject().skills, false)
})

test('pack data is cleaned: blank track max, string rating mods', { skip }, () => {
  const d = new M.DesignModel({
    track: { max: '' },
    ratingMods: [{ rating: 'saws', value: '2', id: 'x' }],
    type: 'engine',
    stakes: 2,
  })
  assert.equal(d.track.max, 0)
  assert.equal(d.ratingMods[0].value, 2)
  assert.equal(d.stakes, 2)
})

test('only mires and reputations carry a track per entry', { skip }, () => {
  const p = new M.PlayerModel({
    drives: [{ id: 'a', text: 'Find home' }],
    mires: [{ id: 'b', text: 'Fear', track: { value: 1, burn: 0, max: 2 } }],
  }).toObject()
  assert.equal('track' in p.drives[0], false)
  assert.deepEqual(p.mires[0].track, { value: 1, burn: 0, max: 2 })
  const s = new M.ShipModel({ reputations: [{ id: 'c', text: 'Guild' }] })
  assert.deepEqual(s.toObject().reputations[0].track, { value: 0, max: 3 })
})

test('hazard senses and raider ratings survive', { skip }, () => {
  const h = new M.HazardModel({ type: 'Pianta', sight: [{ id: 's', text: 'Red' }] })
  assert.equal(h.sight[0].text, 'Red')
  const r = new M.RaiderModel({})
  assert.equal(r.ratings.depth.max, 3)
  assert.equal(r.damageMode, 'equal')
})

test('resources default to unused and retain their used state', { skip }, () => {
  assert.equal(new M.ResourceModel({}).used, false)
  assert.equal(new M.ResourceModel({ used: true }).toObject().used, true)
})

test('new aspects and temporary tracks use their creation track lengths', { skip }, () => {
  assert.equal(new M.AspectModel({}).track.max, 5)
  assert.equal(new M.TemporaryTrackModel({}).track.max, 2)
  assert.equal(new M.AttributeModel({ type: 'aspect' }).track.max, 0)
})

test('character creation finishes and its sheet renders with Foundry templates', { skip }, async () => {
  const require = createRequire(pathToFileURL(`${app}/package.json`))
  const handlebars = require('handlebars').create()
  globalThis.Handlebars = handlebars
  for (const [name, helper] of Object.entries({
    localize: (key) => key,
    eq: (a, b) => a === b,
    gt: (a, b) => a > b,
    concat: (...args) => args.slice(0, -1).join(''),
  })) handlebars.registerHelper(name, helper)

  const render = async (path, context) => {
    const file = new URL(`../${path.replace('systems/wildsea/', '')}`, import.meta.url)
    return handlebars.compile(await readFile(file, 'utf8'))(context)
  }
  class Application {
    async _prepareContext() { return { editable: true } }
    async render() {
      const context = await this._prepareContext()
      this.html = await render(this.constructor.PARTS.sheet.template, context)
      return this
    }
    async close() { this.closed = true }
  }
  foundry.applications = {
    api: { ApplicationV2: Application, HandlebarsApplicationMixin: (base) => base },
    sheets: { ActorSheetV2: Application },
    ux: { TextEditor: { implementation: { enrichHTML: async (html) => html } } },
    handlebars: {
      loadTemplates: async (paths) => {
        for (const path of paths) {
          const file = new URL(`../${path.replace('systems/wildsea/', '')}`, import.meta.url)
          handlebars.registerPartial(path, await readFile(file, 'utf8'))
        }
      },
    },
  }
  foundry.utils = { randomID: (() => { let id = 0; return () => `id${++id}` })() }
  globalThis.game = {
    i18n: { localize: (key) => key },
    settings: { get: () => false },
  }

  const { loadHandlebarsHelpers, loadHandlebarsPartials } = await import('../system/preload.js')
  loadHandlebarsHelpers()
  await loadHandlebarsPartials()
  const { default: PlayerSheet } = await import('../system/sheets/player.js')
  const { default: Generator } = await import('../system/applications/character_generator.js')
  const makeActor = (data) => {
    const items = data.items.map((item, index) => ({
      ...item, id: `item${index}`, sort: index,
    }))
    const actor = {
      name: data.name,
      type: 'player',
      system: new M.PlayerModel(data.system),
      items,
      itemTypes: {
        aspect: items.filter((item) => item.type === 'aspect'),
        resource: items.filter((item) => item.type === 'resource'),
        temporaryTrack: [],
      },
    }
    actor.sheet = new PlayerSheet()
    actor.sheet.actor = actor
    return actor
  }
  const existing = makeActor({ name: 'Existing character', system: {}, items: [] })
  await existing.sheet.render()
  assert.match(existing.sheet.html, /Existing character/)
  assert.match(existing.sheet.html, /player-sheet/)

  const options = (prefix, type, count) => Array.from({ length: count }, (_, i) => {
    const id = `${prefix}${i}`
    const system = type === 'aspect'
      ? { type: 'trait', track: { value: 0, burn: 0, max: 5 }, details: '' }
      : { type: type === 'resource' ? 'whisper' : type, tags: '', details: '' }
    return {
      id, uuid: `Compendium.wildsea.test.Item.${id}`, name: id, type, system,
      synergyTags: [], toObject() { return { name: id, type, system } },
    }
  })
  const aspects = options('aspect', 'aspect', 4)
  const resources = options('resource', 'resource', 4)
  const drives = options('drive', 'drive', 3)
  const mires = options('mire', 'mire', 3)
  const backgrounds = ['bloodline', 'origin', 'post'].map((kind) => ({ kind, name: kind }))
  const registry = {
    backgrounds,
    aspects: new Map(aspects.map((item) => [item.id, item])),
    resources: new Map(resources.map((item) => [item.id, item])),
    drives: new Map([...drives, ...mires].map((item) => [item.id, item])),
    load: async () => registry,
    tagsFor: () => [],
    backgroundFor: (kind, name) => backgrounds.find((item) => item.kind === kind && item.name === name),
    aspectOptions: () => aspects,
    resourceOptions: () => resources,
    driveOptions: (_draft, kind) => kind === 'drive' ? drives : mires,
  }
  let created
  globalThis.Actor = { create: async (data) => (created = makeActor(data)) }
  const generator = new Generator()
  generator.registry = registry
  generator.render = async () => generator
  await generator.suggestAll()
  generator.step = 1
  const ranks = await generator._prepareContext({})
  assert.match(await render(Generator.PARTS.step.template, ranks), /data-action="adjustRank"/)
  generator.step = 4
  const finalStep = await generator._prepareContext({})
  assert.equal(finalStep.canCreate, true)
  assert.match(await render(Generator.PARTS.footer.template, finalStep), /data-action="createCharacter"/)
  const errors = []
  globalThis.ui = { notifications: { error: (text) => errors.push(text), warn() {} } }

  // a failed save says so and leaves the wizard open to try again
  globalThis.Actor = { create: async () => { throw new Error('denied') } }
  const quiet = console.error
  console.error = () => {}
  await generator.createCharacter()
  assert.deepEqual(errors, ['wildsea.GENERATOR.createFailed'])
  assert.equal(generator.closed, undefined)
  assert.equal(generator.creating, false)

  // a sheet that fails to open must not leave Create enabled: the
  // character exists, a second click would make a duplicate
  errors.length = 0
  let creations = 0
  globalThis.Actor = {
    create: async (data) => {
      creations++
      const actor = makeActor(data)
      actor.sheet.render = async () => { throw new Error('template missing') }
      return actor
    },
  }
  await generator.createCharacter()
  console.error = quiet
  assert.equal(creations, 1)
  assert.equal(generator.closed, true)
  assert.deepEqual(errors, ['wildsea.GENERATOR.sheetFailed'])

  // a click while the window closes creates nothing
  await generator.createCharacter()
  assert.equal(creations, 1)

  // the same draft in a new wizard
  generator.creating = false
  generator.closed = false
  globalThis.Actor = { create: async (data) => (created = makeActor(data)) }
  await generator.createCharacter()
  assert.equal(generator.closed, true)
  assert.equal(created.name, generator.draft.name)
  assert.equal(created.items.length, 8)
  assert.match(created.sheet.html, /player-sheet/)
})
