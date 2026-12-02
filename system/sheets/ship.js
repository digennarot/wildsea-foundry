import { WILDSEA } from '../config.js'
import { renderDialog } from '../dialog.js'
import WildseaActorSheet, { bySort, sheetPart } from './actor.js'
import { attack, rollRating } from '../naval.js'
import { shipRatingDice, weaponKind } from '../naval_rules.js'

export default class WildseaShipSheet extends WildseaActorSheet {
  static DEFAULT_OPTIONS = {
    actions: {
      ratingRoll: function (_event, target) {
        return this.ratingRoll(target.dataset.rating)
      },
      navalAttack: function (_event, target) {
        return this.navalAttack(target.dataset.itemId)
      },
      toggleDamaged: function (_event, target) {
        const fitting = this.actor.items.get(target.dataset.fittingId)
        return fitting?.update({ 'system.damaged': !fitting.system.damaged })
      },
    },
  }

  static PARTS = sheetPart('ship.hbs')

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    const { items, itemTypes } = this.actor

    context.stakesUsed = 0
    context.navalWeapons = {}
    for (const item of items) {
      context.navalWeapons[item.id] = !!weaponKind(item)
      context.stakesUsed += parseInt(item.system.stakes) || 0
    }

    context.designs = {}
    for (const designType of WILDSEA.designTypes)
      context.designs[designType] = itemTypes.design.filter(
        (d) => d.system.type === designType,
      )

    context.system.designs = itemTypes.design.sort(bySort)
    context.system.fittings = itemTypes.fitting.sort(bySort)
    context.system.undercrew = itemTypes.undercrew.sort(bySort)
    return context
  }

  async addItem({ itemType, itemSubtype }) {
    switch (itemType) {
      case 'cargoPassengers':
      case 'conditions':
      case 'reputations':
        return this.addSlimItem(itemType)
      case 'design':
        return this.addEmbeddedDocument({
          name: game.i18n.localize('wildsea.newDesignName', {
            subtype: game.i18n.localize(`wildsea.${itemSubtype}`),
          }),
          type: 'design',
          system: {
            details: game.i18n.localize('wildsea.newDesignDetails'),
            type: itemSubtype,
          },
        })
      case 'fittings':
        return this.addEmbeddedDocument({
          name: game.i18n.localize('wildsea.newFittingName'),
          type: 'fitting',
          system: { details: game.i18n.localize('wildsea.newFittingDetail') },
        })
      case 'undercrew':
        return this.addEmbeddedDocument({
          name: game.i18n.localize('wildsea.newUndercrewName'),
          type: 'undercrew',
          system: { details: game.i18n.localize('wildsea.newUndercrewDetails') },
        })
      default:
        return super.addItem({ itemType })
    }
  }

  // Dropped faction journals (flags.wildsea.faction) become reputation tracks
  async _onDrop(event) {
    const faction = await this.dropFaction(event)
    if (faction === undefined) return super._onDrop(event)
    if (!faction) return null

    if (this.actor.system.reputations.some((r) => r.text === faction.name)) {
      ui.notifications.info(
        game.i18n.localize('wildsea.reputationExists', { name: faction.name }),
      )
      return null
    }
    return this.createSlimItem('reputations', faction.name)
  }

  // The ship has no resource list: dropped resources and passengers go to
  // Cargo & Passengers
  async _onDropItem(event, item) {
    if (!this.actor.isOwner) return null
    const isPassenger =
      item.type === 'attribute' && item.system.type === 'passenger'
    if (item.type !== 'resource' && !isPassenger)
      return super._onDropItem(event, item)

    const tags = (item.system.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t && !/^(cargo|carico)$/i.test(t))
    const text = tags.length ? `${item.name} (${tags.join(', ')})` : item.name
    return this.createSlimItem('cargoPassengers', text)
  }

  async ratingRoll(rating) {
    const data = await renderDialog(
      game.i18n.localize('wildsea.ratingRoll'),
      (form) => ({
        rating: form.rating.value,
        cut: parseInt(form.cut.value || 0),
      }),
      { rating, ratings: shipRatingDice(this.actor.system.ratings) },
      'systems/wildsea/templates/dialogs/rating_roll.hbs',
    )
    if (data.cancelled) return

    // the dialog may switch to another rating than the one clicked
    return rollRating(this.actor, data.rating, data.cut)
  }

  // Attacks another ship or a raider with an armament, the bite or the
  // crew's own weapons
  async navalAttack(itemId) {
    return attack(this.actor, itemId)
  }
}
