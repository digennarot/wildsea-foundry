import { damageShip } from '../naval.js'
import { damageTracks, isDisabled } from '../naval_rules.js'
import WildseaActorSheet, { bySort, sheetPart } from './actor.js'
import { addHazardItem, hazardContext } from './adversary.js'
import WildseaShipSheet from './ship.js'

// A raider ship (rulebook ch.10, "Navi Predoniche"): an active hazard with
// the ratings of a ship, its armaments, and the drives, aspects and quirks of
// a hazard. Its damage goes on its ratings or on tracks for its parts.
export default class WildseaRaiderSheet extends WildseaShipSheet {
  static PARTS = sheetPart('raider.hbs')

  async _prepareContext(options) {
    const context = hazardContext(
      this.actor,
      await super._prepareContext(options),
    )

    context.parts = this.actor.itemTypes.shipPart.sort(bySort)
    const tracks = damageTracks(this.actor)
    context.boxes = tracks.reduce((sum, t) => sum + t.track.max, 0)
    context.disabled = isDisabled(tracks)
    return context
  }

  // A raider strikes the crew's ship: the Firefly picks the rating and damage
  async navalAttack(itemId) {
    return damageShip(this.actor, { itemId })
  }

  async addItem(data) {
    if (await addHazardItem.call(this, data)) return
    if (data.itemType !== 'shipPart') return super.addItem(data)
    return this.addEmbeddedDocument({
      name: game.i18n.localize('wildsea.NAVAL.newPartName'),
      type: 'shipPart',
      system: { details: game.i18n.localize('wildsea.NAVAL.newPartDetails') },
    })
  }

  // Dropped items are embedded as on a hazard: a raider has no cargo list
  // and no reputations
  async _onDrop(event) {
    return WildseaActorSheet.prototype._onDrop.call(this, event)
  }

  async _onDropItem(event, item) {
    return WildseaActorSheet.prototype._onDropItem.call(this, event, item)
  }
}
