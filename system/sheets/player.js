import { WILDSEA } from '../config.js'
import { listToRows } from '../helpers.js'
import WildseaActorSheet, { bySort, sheetPart } from './actor.js'

export default class WildseaPlayerSheet extends WildseaActorSheet {
  static DEFAULT_OPTIONS = {
    actions: {
      // edges, skills and languages go into the dice pool
      roll: function (_event, target) {
        const { type, value } = target.dataset
        const pool = game.wildsea.dicePool
        const set = { edge: 'setEdge', skill: 'setSkill', language: 'setLanguage' }
        if (set[type]) pool[set[type]](value)
      },
    },
  }

  static PARTS = sheetPart('player.hbs')

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    const { itemTypes, system } = this.actor

    context.edgesList = listToRows(WILDSEA.edges, 3)
    context.skillsList = listToRows(WILDSEA.skills, 2)
    context.languagesList = listToRows(WILDSEA.languages, 2)

    const resources = itemTypes.resource.sort(bySort)
    context.system.resources = resources
    for (const type of WILDSEA.resourceTypes)
      context.system[type] = resources.filter((r) => r.system.type === type)

    for (const subtype of WILDSEA.milestoneSubtypes)
      context.system[`milestone_${subtype}`] = system.milestones.filter(
        (m) => m.subtype === subtype,
      )

    context.aspects = itemTypes.aspect.sort(bySort)
    context.temporaryTracks = itemTypes.temporaryTrack.sort(bySort)
    return context
  }

  async addItem({ itemType, itemSubtype }) {
    switch (itemType) {
      case 'aspect':
        return this.addEmbeddedDocument({
          name: game.i18n.localize('wildsea.newAspectName'),
          type: 'aspect',
          system: { details: game.i18n.localize('wildsea.newAspectDetails') },
        })
      case 'drive':
        return this.addSlimItem('drives')
      case 'milestone':
        return this.addSlimItem('milestones', itemSubtype)
      case 'mire':
      case 'mires':
        return this.addSlimItem('mires')
      case 'resource':
        return this.addEmbeddedDocument({
          name: game.i18n.localize('wildsea.newResourceName'),
          type: 'resource',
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
        return super.addItem({ itemType })
    }
  }

  // Bloodlines, origins and posts fill in the background fields, and
  // drives, mires and milestones are added to their lists, instead of
  // being embedded as items
  async _onDropItem(event, item) {
    if (!this.actor.isOwner) return null
    if (item.type !== 'attribute') return super._onDropItem(event, item)
    const field = item.system.type

    const slim = WILDSEA.slimDropTypes[field]
    if (slim) {
      const [itemType, subtype] = slim
      const exists = this.actor.system[itemType].some(
        (i) => i.text === item.name && (i.subtype || null) === subtype,
      )
      if (exists) {
        ui.notifications.warn(
          game.i18n.localize('wildsea.slimExists', { name: item.name }),
        )
        return null
      }
      return this.createSlimItem(itemType, item.name, subtype)
    }

    if (WILDSEA.backgroundFields.includes(field)) {
      await this.actor.update({ [`system.${field}`]: item.name })
      ui.notifications.info(
        game.i18n.localize('wildsea.backgroundSet', {
          field: game.i18n.localize(`wildsea.${field}`),
          name: item.name,
        }),
      )
      return null
    }
    return super._onDropItem(event, item)
  }
}
