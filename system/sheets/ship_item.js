import { WILDSEA } from '../config.js'
import WildseaItemSheet from './item.js'
import { renderDialog } from '../dialog.js'

const RATING_MOD_DIALOG = 'systems/wildsea/templates/dialogs/design_rating_mod.hbs'

const processRatingModDialog = (form) =>
  form.rating.value
    ? { rating: form.rating.value, value: parseInt(form.value.value || 0) }
    : { cancelled: true }

// Designs, fittings and undercrew: a description tab and the rating changes
// the part brings to its ship
export default class WildseaShipItemSheet extends WildseaItemSheet {
  static DEFAULT_OPTIONS = {
    position: { height: 'auto' },
    actions: {
      addRatingMod: function () {
        return this.editRatingMod()
      },
      editRatingMod: function (_event, target) {
        return this.editRatingMod(target.dataset.ratingModId)
      },
      deleteRatingMod: function (_event, target) {
        const id = target.dataset.ratingModId
        return this.item.update({
          'system.ratingMods': this.item.system.ratingMods.filter(
            (m) => m.id !== id,
          ),
        })
      },
      editEffect: function (_event, target) {
        this.item.effects
          .get(target.dataset.effectId)
          ?.sheet.render({ force: true })
      },
      deleteEffect: function (_event, target) {
        return this.item.effects.get(target.dataset.effectId)?.delete()
      },
    },
  }

  static PARTS = WildseaItemSheet.part('ship_item.hbs')

  tabGroups = { primary: 'main' }

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    context.hasTrack = this.item.type === 'undercrew'
    const active = this.tabGroups.primary
    context.tabs = { main: '', ratingMods: '', [active]: 'active' }
    return context
  }

  /** Adds a rating mod, or edits the one with `id`. */
  async editRatingMod(id = null) {
    const ratingMods = foundry.utils.deepClone(this.item.system.ratingMods)
    const current = ratingMods.find((m) => m.id === id)

    const data = await renderDialog(
      game.i18n.localize('wildsea.ratingMod'),
      processRatingModDialog,
      { config: WILDSEA, ...current },
      RATING_MOD_DIALOG,
    )
    if (data.cancelled) return

    if (current) Object.assign(current, data)
    else ratingMods.push({ id: foundry.utils.randomID(), ...data })
    return this.item.update({ 'system.ratingMods': ratingMods })
  }
}
