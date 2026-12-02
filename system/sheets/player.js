import { WILDSEA } from '../config.js'
import { listToRows } from '../helpers.js'
import WildseaActorSheet, { bySort, sheetPart } from './actor.js'

export default class WildseaPlayerSheet extends WildseaActorSheet {
  static DEFAULT_OPTIONS = {
    actions: {
      editPlayerItem: function (_event, target) {
        return this.actor.items.get(target.dataset.itemId)?.sheet.render({ force: true })
      },
      editPlayerSlimItem: function (_event, target) {
        return this.editSlimItem(target.dataset.itemId, target.dataset.itemType)
      },
    },
  }

  static PARTS = sheetPart('player.hbs')

  tabGroups = { primary: 'background' }

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    const { itemTypes, system } = this.actor
    const active = this.tabGroups.primary
    context.tabs = {
      background: '',
      skills: '',
      aspects: '',
      temporaryTracks: '',
      resources: '',
      drives: '',
      [active]: 'active',
    }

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

  // seven aspects at most; the GM may go beyond, with a warning
  aspectLimitReached() {
    if (this.actor.itemTypes.aspect.length < WILDSEA.aspectMax) return false
    ui.notifications.warn(
      game.i18n.format('wildsea.aspectLimit', { max: WILDSEA.aspectMax }),
    )
    return !game.user.isGM
  }

  async addItem({ itemType, itemSubtype }) {
    switch (itemType) {
      case 'aspect':
        if (this.aspectLimitReached()) return null
        return this.addEmbeddedDocument({
          name: game.i18n.localize('wildsea.newAspectName'),
          type: 'aspect',
          system: {
            details: game.i18n.localize('wildsea.newAspectDetails'),
            type: 'trait',
            track: { value: 0, burn: 0, max: 5 },
          },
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
    if (item.type === 'aspect' && item.parent !== this.actor && this.aspectLimitReached())
      return null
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
