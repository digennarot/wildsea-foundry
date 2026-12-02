import { WILDSEA } from '../config.js'
import {
  clamp,
  clickModifiers,
  enrich,
  markTrack,
  moveNextTo,
  renderTemplate,
} from '../helpers.js'
import { renderDialog } from '../dialog.js'
import SortableJS from '../lib/sortable.complete.esm.js'

const { HandlebarsApplicationMixin } = foundry.applications.api
const { ActorSheetV2 } = foundry.applications.sheets

export { bySort } from '../helpers.js'

/** The single Handlebars part of a sheet. */
export const sheetPart = (template) => ({
  sheet: {
    template: `${WILDSEA.root_path}/templates/sheets/${template}`,
    scrollable: [''],
  },
})

// player edges, skills and languages, clicked on their rank track
const RANKS = {
  edge: ['edges', () => WILDSEA.edgeMax],
  skill: ['skills', () => WILDSEA.skillMax],
  language: ['languages', () => WILDSEA.languageMax],
}

/**
 * Shared base of every Wildsea actor sheet: one click handler for every
 * kind of track, slim lists (drives, mires, senses…) kept on the actor, and
 * the item and slim context menus.
 */
export default class WildseaActorSheet extends HandlebarsApplicationMixin(
  ActorSheetV2,
) {
  static DEFAULT_OPTIONS = {
    classes: ['wildsea-sheet', 'actor'],
    position: { width: 1000, height: 750 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      track: function (event, target) {
        return this.adjustTrack(event, target, 1)
      },
      addItem: function (_event, target) {
        return this.addItem(target.dataset)
      },
      collapse: function (_event, target) {
        return this.toggleCollapsed(target.closest('.item').dataset.itemId)
      },
    },
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    const actor = this.actor

    const enriched = {}
    for (const item of actor.items)
      enriched[item.id] = await enrich(item.system.details)

    return Object.assign(context, {
      actor,
      // a copy: sheets add their sorted lists without touching the actor
      system: { ...actor.system },
      config: WILDSEA,
      enriched,
      enrichedDetails: await enrich(actor.system.description),
      showBurnTooltip: game.settings.get('wildsea', 'showBurnTooltip'),
      showAttributeTooltip: game.settings.get('wildsea', 'showAttributeTooltip'),
    })
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options)
    if (!this.isEditable) return

    // a right click clears what a left click marks
    this.element.addEventListener('contextmenu', (event) => {
      const target = event.target.closest('[data-action="track"]')
      if (!target) return
      event.preventDefault()
      this.adjustTrack(event, target, -1)
    })

    this._createContextMenu(() => this.itemContextMenu(), '.itemContextMenu', {
      fixed: true,
    })
    this._createContextMenu(() => this.slimContextMenu(), '.slimContextMenu', {
      fixed: true,
    })
  }

  async _onRender(context, options) {
    await super._onRender(context, options)
    if (this.isEditable)
      for (const list of this.element.querySelectorAll('.slim-list'))
        this.reorderSlimListHandler(list)
  }

  itemContextMenu() {
    const itemOf = (el) =>
      this.actor.items.get(el.closest('.item').dataset.itemId)
    return [
      {
        name: 'wildsea.toChat',
        icon: '<i class="fas fa-comment"></i>',
        callback: (el) => this.sendItemToChat(itemOf(el)),
      },
      {
        name: 'wildsea.edit',
        icon: '<i class="fas fa-edit"></i>',
        callback: (el) => itemOf(el)?.sheet.render({ force: true }),
      },
      {
        name: 'wildsea.delete',
        icon: '<i class="fas fa-trash"></i>',
        callback: (el) => itemOf(el)?.delete(),
      },
    ]
  }

  slimContextMenu() {
    const args = (el) => [el.dataset.itemId, el.dataset.itemType]
    return [
      {
        name: 'wildsea.toChat',
        icon: '<i class="fas fa-comment"></i>',
        callback: (el) => this.sendSlimToChat(...args(el)),
      },
      {
        name: 'wildsea.edit',
        icon: '<i class="fas fa-edit"></i>',
        callback: (el) => this.editSlimItem(...args(el)),
      },
      {
        name: 'wildsea.delete',
        icon: '<i class="fas fa-trash"></i>',
        callback: (el) => this.removeSlimItem(...args(el)),
      },
    ]
  }

  /** Overridden by each sheet: what its "+" buttons add. */
  async addItem({ itemType }) {
    ui.notifications.warn(`Type "${itemType}" not recognised or not implemented`)
  }

  /**
   * Marks (change 1) or clears (change -1) a box of any track on the sheet:
   * ranks, ratings, slim tracks (mires, reputations) and item tracks.
   * Shift or ctrl burns instead.
   */
  async adjustTrack(event, target, change) {
    const { itemId, itemType } = target.dataset
    const burn = clickModifiers(event)

    if (RANKS[itemType]) {
      const [list, max] = RANKS[itemType]
      const current = this.actor.system[list][itemId] || 0
      return this.actor.update({
        [`system.${list}.${itemId}`]: clamp(current + change, max()),
      })
    }
    if (itemType === 'rating') return this.adjustRating(itemId, change, burn)
    if (Array.isArray(this.actor.system[itemType]))
      return this.adjustSlimTrack(itemId, itemType, burn, change)

    const item = this.actor.items.get(itemId)
    if (item?.system.track)
      return item.update({
        'system.track': markTrack(item.system.track, change, burn),
      })
  }

  async adjustRating(rating, change, isBurn) {
    const track = this.actor.system.ratings?.[rating]
    if (!track) return
    return this.actor.update({
      [`system.ratings.${rating}`]: markTrack(
        { ...track, max: track.max || 6 },
        change,
        isBurn,
      ),
    })
  }

  async addEmbeddedDocument(itemData) {
    const docs = await this.actor.createEmbeddedDocuments('Item', [itemData])
    docs.forEach((item) => item.sheet.render({ force: true }))
  }

  slimList(itemType) {
    return foundry.utils.deepClone(this.actor.system[itemType] ?? [])
  }

  async addSlimItem(itemType, itemSubtype = null) {
    const data = await renderDialog(
      game.i18n.localize('wildsea.newSlim', {
        type: game.i18n.localize(`wildsea.${itemType}`),
      }),
      processSlimDialog,
    )
    if (data.cancelled) return
    return this.createSlimItem(itemType, data.text, itemSubtype)
  }

  async createSlimItem(itemType, text, itemSubtype = null) {
    const slim = {
      id: foundry.utils.randomID(),
      text,
      ...foundry.utils.deepClone(WILDSEA.slimDefaults[itemType] || {}),
    }
    if (itemSubtype) slim.subtype = itemSubtype

    return this.actor.update({
      [`system.${itemType}`]: [...this.slimList(itemType), slim],
    })
  }

  async editSlimItem(itemId, itemType) {
    const items = this.slimList(itemType)
    const item = items.find((i) => i.id === itemId)
    if (!item) return

    const data = await renderDialog(
      game.i18n.localize('wildsea.editSlim', {
        type: game.i18n.localize(`wildsea.${itemType}`),
      }),
      processSlimDialog,
      item,
    )
    if (data.cancelled || !data.text) return

    item.text = data.text
    return this.actor.update({ [`system.${itemType}`]: items })
  }

  async adjustSlimTrack(itemId, itemType, isBurn, value = 1) {
    const items = this.slimList(itemType)
    const item = items.find((i) => i.id === itemId)
    if (!item?.track) return

    Object.assign(item.track, markTrack(item.track, value, isBurn))
    return this.actor.update({ [`system.${itemType}`]: items })
  }

  async removeSlimItem(itemId, itemType) {
    return this.actor.update({
      [`system.${itemType}`]: this.slimList(itemType).filter(
        (i) => i.id !== itemId,
      ),
    })
  }

  async sendSlimToChat(itemId, itemType) {
    const item = this.slimList(itemType).find((i) => i.id === itemId)
    if (!item) return
    item.title = game.i18n.localize(`wildsea.${itemType}`)
    return postToChat('systems/wildsea/templates/chat/slim.hbs', item)
  }

  async sendItemToChat(item) {
    if (item) return postToChat('systems/wildsea/templates/chat/item.hbs', item)
  }

  async toggleCollapsed(itemId) {
    const item = this.actor.items.get(itemId)
    if (item) return item.update({ 'system.collapsed': !item.system.collapsed })
  }

  reorderSlimListHandler(list) {
    new SortableJS(list, {
      animation: 200,
      direction: 'vertical',
      draggable: '.slim-item',
      dragClass: 'drag-preview',
      ghostClass: 'drag-gap',
      onEnd: (event) => {
        const { itemId, itemType } = event.item.dataset
        const neighbour = (el) =>
          el?.matches('.slim-item') ? el.dataset.itemId : undefined
        this.moveSlimItem(itemId, itemType, {
          beforeId: neighbour(event.item.nextElementSibling),
          afterId: neighbour(event.item.previousElementSibling),
        })
      },
    })
  }

  moveSlimItem(id, itemType, neighbours) {
    const items = moveNextTo(this.slimList(itemType), id, neighbours)
    if (items) return this.actor.update({ [`system.${itemType}`]: items })
  }

  /**
   * A dropped faction journal (flags.wildsea.faction): undefined when the
   * drop is no journal at all, null when it is a journal to refuse.
   */
  async dropFaction(event) {
    const TextEditor = foundry.applications.ux.TextEditor.implementation
    const data = TextEditor.getDragEventData(event)
    if (!['JournalEntry', 'JournalEntryPage'].includes(data.type)) return
    let doc = await fromUuid(data.uuid)
    if (doc?.documentName === 'JournalEntryPage') doc = doc.parent
    return doc?.getFlag('wildsea', 'faction') && this.actor.isOwner ? doc : null
  }
}

const processSlimDialog = (form) => ({ text: form.text.value.trim() })

const postToChat = async (template, data) =>
  ChatMessage.create({
    author: game.user.id,
    speaker: ChatMessage.getSpeaker(),
    content: await renderTemplate(template, data),
  })
