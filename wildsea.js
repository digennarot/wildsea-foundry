import { WILDSEA, registerSystemSettings } from './system/config.js'
import {
  loadHandlebarsHelpers,
  loadHandlebarsPartials,
} from './system/preload.js'
import WildseaActor from './system/actor.js'
import { addDiceColor, postRollCard, readPool, rollPool } from './system/dice.js'
import WildseaAspectSheet from './system/sheets/aspect.js'
import WildseaAttributeSheet from './system/sheets/attribute.js'
import WildseaDicePool from './system/applications/dice_pool.js'
import WildseaCharacterGenerator from './system/applications/character_generator.js'
import WildseaItem from './system/item.js'
import WildseaJournalSheet from './system/sheets/journal.js'
import WildseaPlayerSheet from './system/sheets/player.js'
import WildseaResourceSheet from './system/sheets/resource.js'
import WildseaShipSheet from './system/sheets/ship.js'
import WildseaShipItemSheet from './system/sheets/ship_item.js'
import WildseaAdversarySheet from './system/sheets/adversary.js'
import WildseaNpcSheet from './system/sheets/npc.js'
import WildseaRaiderSheet from './system/sheets/raider.js'
import WildseaShipPartSheet from './system/sheets/ship_part.js'
import { setupNaval } from './system/naval.js'
import { setupRollCard } from './system/roll_card.js'
import { localizePackFolder } from './system/pack_folder.js'
import { setupEnrichers } from './system/enrichers.js'
import { runMigrations } from './system/migrations.js'
import { registerDataModels } from './system/data/models.js'
import {
  ensureActiveScene,
  readyCinema,
  registerCinemaSettings,
  setupCinema,
} from './system/cinema.js'

import * as WildseaTracks from './system/applications/tracks/index.js'
import * as WildseaFocus from './system/applications/focus/index.js'
import * as WildseaDiceTray from './system/applications/dice_tray/index.js'

Hooks.once('init', () => {
  console.log('wildsea | Initializing')

  registerSystemSettings()
  registerCinemaSettings()

  if (game.settings.get('wildsea', 'showDepth'))
    WILDSEA.shipRatings.push('depth')

  CONFIG.wildsea = WILDSEA
  CONFIG.ActiveEffect.legacyTransferral = false
  // dice pools, also used by the ship combat companion module
  game.wildsea = { dice: { readPool, rollPool, postRollCard } }

  WildseaTracks.setup()
  WildseaFocus.setup()
  WildseaDiceTray.setup()
  setupCinema()
  setupNaval()
  setupRollCard()
  loadHandlebarsPartials()
  loadHandlebarsHelpers()
  setupEnrichers()

  registerDataModels()
  CONFIG.Actor.documentClass = WildseaActor
  CONFIG.Item.documentClass = WildseaItem

  const { DocumentSheetConfig } = foundry.applications.apps
  const sheet = (doc, cls, types) =>
    DocumentSheetConfig.registerSheet(doc, 'wildsea', cls, {
      types,
      makeDefault: true,
    })
  sheet(Actor, WildseaPlayerSheet, ['player'])
  sheet(Actor, WildseaShipSheet, ['ship'])
  sheet(Actor, WildseaAdversarySheet, ['hazard'])
  sheet(Actor, WildseaNpcSheet, ['npc'])
  sheet(Actor, WildseaRaiderSheet, ['raider'])
  sheet(Item, WildseaAspectSheet, ['aspect', 'temporaryTrack'])
  sheet(Item, WildseaResourceSheet, ['resource'])
  sheet(Item, WildseaShipItemSheet, ['design', 'fitting', 'undercrew'])
  sheet(Item, WildseaAttributeSheet, ['attribute'])
  sheet(Item, WildseaShipPartSheet, ['shipPart'])
  sheet(JournalEntry, WildseaJournalSheet)
})

// Compendium translations, applied by the Babele module when it is active
Hooks.once('babele.init', (babele) => {
  babele.setSystemTranslationsDir('lang/compendium')
})

Hooks.once('ready', async () => {
  await runMigrations()
  await readyCinema()
  await ensureActiveScene()
  await localizePackFolder()
})

Hooks.on('ready', async () => {
  game.wildsea.dicePool = new WildseaDicePool()
})

// Tracks written in journal pages are added to the track panel on a click
Hooks.on('renderJournalEntryPageSheet', (_sheet, html) => {
  // the sheet element survives re-renders: listen once
  if (!game.user.isGM || html.dataset.wildseaTracks) return
  html.dataset.wildseaTracks = 'true'
  html.addEventListener('click', async (event) => {
    const track = event.target.closest('.track')
    if (!track) return

    const result = await game.wildsea.trackDatabase.showTrackDialog(
      'wildsea.TRACKS.addTrack',
      { ...track.dataset },
    )
    if (result.cancelled) return
    game.wildsea.trackDatabase.addTrack({ ...result })
  })
})

Hooks.on('getSceneControlButtons', (controls) => {
  controls.tokens.tools.wildseaDicePool = {
    name: 'wildseaDicePool',
    order: 99,
    title: 'wildsea.dicePoolTitle',
    icon: 'fas fa-dice',
    button: true,
    onChange: () => game.wildsea.dicePool?.toggle(),
  }
})

Hooks.on('renderActorDirectory', (_directory, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0]
  if (!root || root.querySelector('.wildsea-create-wizard')) return
  const createButton = root.querySelector(
    '[data-action="createEntry"], .create-entry',
  )
  if (!createButton) return

  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'create-entry wildsea-create-wizard'
  const icon = document.createElement('i')
  icon.className = 'fa-solid fa-wand-magic-sparkles'
  const label = document.createElement('span')
  label.textContent = game.i18n.localize('wildsea.GENERATOR.directoryButton')
  button.append(icon, label)
  button.addEventListener('click', () =>
    new WildseaCharacterGenerator().render({ force: true }),
  )
  createButton.after(button)
})

Hooks.once('diceSoNiceReady', (dice3d) => {
  const dark = '#2e2c20'
  const mid = '#626256'
  const light = '#858778'

  addDiceColor(dice3d, 'wildsea-dark', 'Dark', dark)
  addDiceColor(dice3d, 'wildsea-mid', 'Mid', mid)
  addDiceColor(dice3d, 'wildsea-light', 'Light', light)
})
