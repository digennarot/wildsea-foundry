import { WILDSEA } from '../config.js'
import { enrich } from '../helpers.js'
import { sheetPart } from './actor.js'

const { HandlebarsApplicationMixin } = foundry.applications.api
const { ItemSheetV2 } = foundry.applications.sheets

/** Shared base of the Wildsea item sheets; subclasses set PARTS. */
export default class WildseaItemSheet extends HandlebarsApplicationMixin(
  ItemSheetV2,
) {
  static DEFAULT_OPTIONS = {
    classes: ['wildsea-sheet', 'item'],
    position: { width: 600, height: 400 },
    window: { resizable: true },
    form: { submitOnChange: true },
  }

  static part = sheetPart

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    return Object.assign(context, {
      item: this.item,
      system: this.item.system,
      config: WILDSEA,
      enrichedDetails: await enrich(this.item.system.details),
      effects: this.item.effects,
    })
  }
}
