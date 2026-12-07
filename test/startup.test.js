import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('system initialization loads the partials needed by character sheets and the generator', async () => {
  const hooks = new Map()
  let partials
  const Application = class {}
  globalThis.Actor = class {}
  globalThis.Item = class {}
  globalThis.JournalEntry = class {}
  globalThis.Collection = Map
  globalThis.foundry = {
    abstract: { DataModel: class {}, TypeDataModel: class {} },
    data: { fields: { BooleanField: class {} } },
    applications: {
      api: { ApplicationV2: Application, HandlebarsApplicationMixin: (base) => base },
      sheets: { ActorSheetV2: Application, ItemSheetV2: Application, journal: { JournalEntrySheet: Application } },
      apps: { DocumentSheetConfig: { registerSheet() {} } },
      handlebars: { loadTemplates: (paths) => { partials = paths } },
    },
  }
  globalThis.Hooks = {
    once: (name, callback) => { if (!hooks.has(name)) hooks.set(name, callback) },
    on() {},
  }
  globalThis.CONFIG = { ActiveEffect: {}, Actor: { dataModels: {} }, Item: { dataModels: {} }, TextEditor: { enrichers: [] } }
  globalThis.game = {
    settings: { register() {}, get: (_scope, key) => key === 'activeTracks' ? {} : false },
  }
  globalThis.Handlebars = { registerHelper() {} }
  globalThis.canvas = { ready: false }

  await import('../wildsea.js')
  globalThis.document = { querySelector: () => null }
  await hooks.get('init')()
  assert.ok(partials, 'init must load Handlebars partials')

  const registered = new Set(partials)
  const visited = new Set()
  const checkPartials = async (path) => {
    if (visited.has(path)) return
    visited.add(path)
    const source = await readFile(new URL(`../${path.replace('systems/wildsea/', '')}`, import.meta.url), 'utf8')
    for (const match of source.matchAll(/\{\{>\s*"([^"]+)"/g)) {
      assert.ok(registered.has(match[1]), `missing partial: ${match[1]}`)
      await checkPartials(match[1])
    }
  }
  await checkPartials('systems/wildsea/templates/sheets/player.hbs')
  await checkPartials('systems/wildsea/templates/applications/character_generator_step.hbs')
})
