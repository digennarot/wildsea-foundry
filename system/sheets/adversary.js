import WildseaActorSheet, { bySort, sheetPart } from './actor.js'
import { DEFAULT_ASPECT_TRACK_MAX, withDefaultTrackMax } from '../helpers.js'

const SENSES = ['sight', 'sound', 'smell', 'taste', 'touch']

// What a hazard (and a raider) is made of: attribute items typed as aspects,
// drives and quirks, plus resources
export const hazardContext = (actor, context) => {
  const attributes = actor.itemTypes.attribute
  context.aspects = attributes
    .filter((a) => a.system.type === 'aspect')
    .map((aspect) => ({
      id: aspect.id,
      name: aspect.name,
      system: {
        ...aspect.system,
        track: withDefaultTrackMax(aspect.system.track),
      },
    }))
  context.drives = attributes.filter((a) => a.system.type === 'drive')
  context.quirks = attributes.filter((a) => a.system.type === 'quirk')
  context.system.resources = actor.itemTypes.resource.sort(bySort)
  return context
}

// The "+" buttons a hazard and a raider share; false when not one of them
export async function addHazardItem({ itemType }) {
  if (['aspect', 'drive', 'quirk'].includes(itemType))
    await this.addEmbeddedDocument({
      name: game.i18n.localize('wildsea.newAttributeName'),
      type: 'attribute',
      system: {
        details: game.i18n.localize('wildsea.newAttributeDetails'),
        type: itemType,
        ...(itemType === 'aspect'
          ? { track: { value: 0, burn: 0, max: DEFAULT_ASPECT_TRACK_MAX } }
          : {}),
      },
    })
  else if (itemType === 'resource')
    await this.addEmbeddedDocument({
      name: game.i18n.localize('wildsea.newResourceName'),
      type: 'resource',
    })
  else if (SENSES.includes(itemType)) await this.addSlimItem(itemType)
  else return false
  return true
}

export default class WildseaAdversarySheet extends WildseaActorSheet {
  static DEFAULT_OPTIONS = { position: { width: 800, height: 700 } }

  static PARTS = sheetPart('adversary.hbs')

  async _prepareContext(options) {
    return hazardContext(this.actor, await super._prepareContext(options))
  }

  async addItem(data) {
    if (!(await addHazardItem.call(this, data))) return super.addItem(data)
  }
}
