import { getFocus, giveFocus, hijackFocus, setFocus } from './index.js'

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

export class WildseaFocusPanel extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  static DEFAULT_OPTIONS = {
    id: 'wildsea-focus-panel',
    window: { frame: false, positioned: false },
    actions: {
      giveFocus: function (_event, target) {
        const actor = game.actors.get(target.dataset.actorId)
        if (!actor) return
        if (game.user.isGM) giveFocus(actor)
        else hijackFocus(actor)
      },
      clearFocus: function () {
        setFocus(null)
      },
    },
  }

  static PARTS = {
    panel: { template: 'systems/wildsea/templates/applications/focus/panel.hbs' },
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    const isGM = game.user.isGM
    const holder = getFocus()
    // Players can only hijack while a GM is connected to apply the request.
    const canAct = isGM || Boolean(game.users.activeGM)
    const actions = []
    for (const actor of canAct ? game.actors : []) {
      if (actor.type !== 'player' || actor.id === holder.actorId) continue
      if (isGM || actor.isOwner)
        actions.push({ id: actor.id, name: actor.name })
    }

    const canClear = isGM && Boolean(holder.name)
    return { ...context, holder, isGM, canClear, actions }
  }
}
