import { WILDSEA } from '../config.js'
import { renderDialog } from '../dialog.js'
import WildseaAdversarySheet from './adversary.js'
import { bySort, sheetPart } from './actor.js'

const hasVowel = (syllable) => /[aeiouy]/i.test(syllable)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

// Chain one to four name elements of a language, as the rulebook appendix
// suggests; elements without vowels (Ns, K...) never start a name, and no
// element follows itself
const generateWord = (syllables, maxParts = 4) => {
  const count = Math.min(pick([1, 2, 2, 2, 3, 3, 3, 4]), maxParts)
  const parts = [pick(syllables.filter(hasVowel))]
  while (parts.length < count)
    parts.push(pick(syllables.filter((s) => s !== parts.at(-1))))

  const word = parts.join('').toLowerCase()
  return word.charAt(0).toUpperCase() + word.slice(1)
}

export const generateName = (language) => {
  const syllables = WILDSEA.nameSyllables[language]
  // Cthonic elements are whole words, so two are already a long name
  const name = generateWord(syllables, language === 'cthonic' ? 2 : 4)

  // Gaudimm names often come with a second name
  if (language === 'gaudimm' && Math.random() < 0.5)
    return `${name} ${generateWord(syllables)}`
  return name
}

export default class WildseaNpcSheet extends WildseaAdversarySheet {
  static DEFAULT_OPTIONS = {
    position: { width: 850, height: 750 },
    actions: {
      generateName: function () {
        return this.promptName()
      },
    },
  }

  static PARTS = sheetPart('npc.hbs')

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    context.aspects = this.actor.itemTypes.aspect.sort(bySort)
    context.temporaryTracks = this.actor.itemTypes.temporaryTrack.sort(bySort)
    return context
  }

  async addItem(data) {
    switch (data.itemType) {
      case 'aspect':
        return this.addEmbeddedDocument({
          name: game.i18n.localize('wildsea.newAspectName'),
          type: 'aspect',
          system: { details: game.i18n.localize('wildsea.newAspectDetails') },
        })
      case 'temporaryTrack':
        return this.addEmbeddedDocument({
          name: game.i18n.localize('wildsea.newTemporaryTrackName'),
          type: 'temporaryTrack',
          system: {
            details: game.i18n.localize('wildsea.newTemporaryTrackDetails'),
          },
        })
      default:
        return super.addItem(data)
    }
  }

  async promptName() {
    const data = await renderDialog(
      game.i18n.localize('wildsea.generateName'),
      (form) => ({ language: form.language.value }),
      {
        languages: Object.keys(WILDSEA.nameSyllables),
        language: this._nameLanguage ?? 'lowSour',
      },
      `${WILDSEA.root_path}/templates/dialogs/npc_name.hbs`,
    )
    if (data.cancelled) return

    // remember the language, so the button can be clicked again for a new name
    this._nameLanguage = data.language
    return this.actor.update({ name: generateName(data.language) })
  }

  // Factions fill in the Faction field
  async _onDrop(event) {
    const faction = await this.dropFaction(event)
    if (faction === undefined) return super._onDrop(event)
    if (faction) return this.actor.update({ 'system.faction': faction.name })
    return null
  }

  // Bloodlines and posts fill in the profile fields; drives are embedded as
  // usual, and other attributes are refused as the sheet cannot show them
  async _onDropItem(event, item) {
    if (!this.actor.isOwner) return null
    if (item.type !== 'attribute') return super._onDropItem(event, item)

    const field = WILDSEA.npcDropFields[item.system.type]
    if (field) {
      await this.actor.update({ [`system.${field}`]: item.name })
      ui.notifications.info(
        game.i18n.localize('wildsea.backgroundSet', {
          field: game.i18n.localize(`wildsea.${field}`),
          name: item.name,
        }),
      )
      return null
    }

    if (item.system.type === 'drive') return super._onDropItem(event, item)

    ui.notifications.warn(
      game.i18n.localize('wildsea.npcDropUnsupported', { name: item.name }),
    )
    return null
  }
}
