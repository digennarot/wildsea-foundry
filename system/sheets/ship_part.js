import { damageTypeOptions } from '../naval_rules.js'
import WildseaItemSheet from './item.js'

const LISTS = ['resistances', 'weaknesses', 'immunities']

// A part of a raider's ship or crew, damaged on its own track
// ("Parte della Ciurma, Parte della Nave")
export default class WildseaShipPartSheet extends WildseaItemSheet {
  static DEFAULT_OPTIONS = { position: { height: 520 } }

  static PARTS = WildseaItemSheet.part('ship_part.hbs')

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    context.damageTypes = damageTypeOptions()
    context.damageLists = LISTS.map((key) => ({
      key,
      selected: this.item.system[key],
    }))
    return context
  }

  // An emptied multiple select is left out of the form data
  _prepareSubmitData(event, form, formData, updateData) {
    const data = super._prepareSubmitData(event, form, formData, updateData)
    data.system ??= {}
    for (const key of LISTS) data.system[key] ??= []
    return data
  }
}
