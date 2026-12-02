// Data models against Foundry's own field classes: `node --test test/`.
// Needs a local Foundry install (FOUNDRY_APP = its resources/app folder);
// skipped without one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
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
