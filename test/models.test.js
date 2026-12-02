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
}

test('a new player gets every rank, Low Sour at 3', { skip }, () => {
  const p = new M.PlayerModel({})
  assert.equal(p.languages.lowSour, 3)
  assert.equal(p.skills.wavewalk, 0)
  assert.deepEqual(p.drives, [])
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
