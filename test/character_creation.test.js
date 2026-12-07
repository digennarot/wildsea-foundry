import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WILDSEA } from '../system/config.js'
import { CREATION_CATALOG, startingRankMax } from '../system/data/creation-catalog.js'
import { SuggestionEngine } from '../system/data/suggestion-engine.js'
import { CharacterCreationRegistry } from '../system/data/character-creation-registry.js'

const draft = (mode = 'novice') => ({
  mode,
  budget: CREATION_CATALOG.modes[mode],
  post: 'Navigatore',
  edges: Object.fromEntries(WILDSEA.edges.map((key) => [key, 0])),
  skills: Object.fromEntries(WILDSEA.skills.map((key) => [key, 0])),
  languages: Object.fromEntries(WILDSEA.languages.map((key) => [key, 0])),
})

test('edge suggestions spend the full budget without exceeding rank one', () => {
  const edges = SuggestionEngine.suggestEdges(draft())
  assert.equal(Object.values(edges).reduce((sum, rank) => sum + rank, 0), 3)
  assert.ok(Object.values(edges).every((rank) => rank <= 1))
})

test('skill and language suggestions spend the selected mode budget', () => {
  for (const mode of ['novice', 'veteran']) {
    const suggested = SuggestionEngine.suggestRanks(draft(mode))
    const spent =
      Object.values(suggested.skills).reduce((sum, rank) => sum + rank, 0) +
      Object.values(suggested.languages).reduce((sum, rank) => sum + rank, 0) -
      3
    assert.equal(spent, CREATION_CATALOG.modes[mode].ranks)
    assert.ok(
      Object.values(suggested.skills).every(
        (rank) => rank <= CREATION_CATALOG.modes[mode].rankMax,
      ),
    )
    assert.equal(suggested.languages.lowSour, 3)
  }
})

test('a Novice never gets a skill or language above rank 2', () => {
  for (let run = 0; run < 50; run++) {
    const { skills, languages } = SuggestionEngine.suggestRanks(draft('novice'))
    assert.ok(Object.values(skills).every((rank) => rank <= 2))
    assert.ok(
      Object.entries(languages).every(
        ([key, rank]) => key === 'lowSour' || rank <= 2,
      ),
    )
  }
})

test('English compendium names get the same tags as the Italian ones', () => {
  const tags = (post) => SuggestionEngine.tagsForDraft({ post })
  assert.deepEqual([...tags('Hacker')], [...tags('Apripista')])
  assert.deepEqual([...tags('Slinger')], [...tags('Artigliere')])
  assert.deepEqual([...tags('Wordbearer')], [...tags('Fattorino')])
  const background = (bloodline) =>
    SuggestionEngine.tagsForDraft({ bloodline })
  assert.deepEqual([...background('Ironbound')], [...background('Corazzata')])
})

test('suggested names are generated from configured Wildsea syllables', () => {
  const name = SuggestionEngine.suggestName()
  assert.ok(name.length > 0)
  assert.ok(WILDSEA.nameSyllables.lowSour.some((syllable) => name.startsWith(syllable)))
})

test('name suggestions use syllables associated with the selected bloodline', () => {
  const name = SuggestionEngine.suggestName({ bloodline: 'Ektus' })
  assert.ok(
    WILDSEA.nameSyllables.saprekk.some((syllable) => name.startsWith(syllable)),
  )
})

test('a full suggestion works on a draft whose budget is a getter, as in the real model', () => {
  class Draft {
    mode = 'novice'
    post = ''
    edges = draft().edges
    skills = draft().skills
    languages = draft().languages
    get budget() {
      return CREATION_CATALOG.modes[this.mode]
    }
  }
  const saved = globalThis.game
  globalThis.game = { i18n: { localize: (key) => key } }
  const option = (id) => ({ uuid: `Compendium.wildsea.x.Item.${id}`, name: id, synergyTags: [] })
  const many = (prefix) => Array.from({ length: 10 }, (_, i) => option(`${prefix}${i}`))
  const registry = {
    backgrounds: ['bloodline', 'origin', 'post'].map((kind) => ({ kind, name: kind })),
    aspects: new Map(),
    aspectOptions: () => many('a'),
    resourceOptions: () => many('r'),
    driveOptions: (_draft, kind) => many(kind),
  }
  try {
    const result = SuggestionEngine.randomizeAll(new Draft(), registry)
    assert.equal(result.aspects.length, CREATION_CATALOG.modes.novice.aspects)
    assert.equal(result.resources.length, CREATION_CATALOG.modes.novice.resources)
  } finally {
    globalThis.game = saved
  }
})

// The starting limits the draft model uses. These run without Foundry, so
// the release check covers them (the draft model tests need Foundry).
test('starting limits: edges stay at 1, Low Sour at 3, skills at the mode limit', () => {
  assert.equal(startingRankMax(CREATION_CATALOG.modes.novice, 'edges', 'grace'), 1)
  assert.equal(startingRankMax(CREATION_CATALOG.modes.novice, 'languages', 'lowSour'), 3)
  assert.equal(startingRankMax(CREATION_CATALOG.modes.novice, 'skills', 'brace'), 2)
  assert.equal(startingRankMax(CREATION_CATALOG.modes.veteran, 'languages', 'cthonic'), 3)
})

test('a Novice gets 8 ranks and 4 aspects, a Wolf of the Wildsea 15 and 6', () => {
  assert.equal(CREATION_CATALOG.modes.novice.ranks, 8)
  assert.equal(CREATION_CATALOG.modes.novice.aspects, 4)
  assert.equal(CREATION_CATALOG.modes.veteran.ranks, 15)
  assert.equal(CREATION_CATALOG.modes.veteran.aspects, 6)
})

test('registry supplements missing background choices without mixing drive types', async () => {
  const item = (id, type, details = '') => ({
    id,
    uuid: `Compendium.wildsea.test.Item.${id}`,
    name: id,
    type: 'attribute',
    system: { type, details },
  })
  const link = (pack, id) => `@UUID[Compendium.wildsea.${pack}.Item.${id}]`
  const backgrounds = [
    item('blood', 'bloodline', `<p>Bloodline. Drag onto a character sheet to set it.</p><h3>Gear</h3>${link('character_aspects', 'gear')}<h3>Resources</h3>${link('resources', 'r1')}<h3>Drives</h3>${link('drives_mires', 'd1')}`),
    item('origin', 'origin'),
    item('post', 'post'),
  ]
  const aspects = [item('gear', 'equipment')]
  const resources = ['r1', 'r2', 'r3', 'r4'].map((id) => item(id, 'resource'))
  const drives = ['d1', 'd2', 'd3'].map((id) => item(id, 'drive'))
  const mires = ['m1', 'm2', 'm3'].map((id) => item(id, 'mire'))
  const packs = {
    'wildsea.backgrounds': backgrounds,
    'wildsea.character_aspects': aspects,
    'wildsea.resources': resources,
    'wildsea.drives_mires': [...drives, ...mires],
  }
  const previousGame = globalThis.game
  globalThis.game = {
    packs: new Map(Object.entries(packs).map(([key, documents]) => [
      key, { getDocuments: async () => documents },
    ])),
    i18n: { localize: (key) => key },
  }
  try {
    const registry = await new CharacterCreationRegistry().load()
    const character = {
      bloodline: 'blood', origin: 'origin', post: 'post', budget: { resources: 4 },
    }
    assert.deepEqual(registry.aspectOptions(character).map((option) => option.id), ['gear'])
    assert.deepEqual(registry.resourceOptions(character).map((option) => option.id), ['r1', 'r2', 'r3', 'r4'])
    assert.deepEqual(registry.driveOptions(character, 'drive').map((option) => option.id), ['d1', 'd2', 'd3'])
    assert.deepEqual(registry.driveOptions(character, 'mire').map((option) => option.id), ['m1', 'm2', 'm3'])
    assert.deepEqual(registry.resourceOptions({ ...character, post: '' }).map((option) => option.id), ['r1'])
    assert.deepEqual(registry.resourceOptions({ ...character, budget: { resources: 1 } }).map((option) => option.id), ['r1'])
    assert.equal(registry.backgroundFor('bloodline', 'blood').tooltip, 'Gear: gear. Resources: r1. Drives: d1.')
  } finally {
    globalThis.game = previousGame
  }
})

