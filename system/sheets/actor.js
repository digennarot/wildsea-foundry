import { WILDSEA } from '../config.js'
import {
  clamp,
  clickModifiers,
  enrich,
  moveNextTo,
  renderTemplate,
} from '../helpers.js'
import { renderDialog } from '../dialog.js'
import { postRollCard, rollPool } from '../dice.js'
import { ratingMarks } from '../naval_rules.js'
import SortableJS from '../lib/sortable.complete.esm.js'
import {
  ResourceCommitter,
  RollPoolComponent,
  RollPoolValidator,
} from '../roll_pool.js'
import { rollNotes, sheetRollFlags } from '../roll_card.js'
import { TrackComponent } from '../track_component.js'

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
      toggleEdge: function (_event, target) {
        if (this._rolling) return
        const key = target.dataset.value
        this.rollPool.leaveRating()
        this.rollPool.edge = this.rollPool.edge === key ? '' : key
        return this.render()
      },
      pickSkill: function (event, target) {
        return this.pickRollSkill(event, target)
      },
      toggleAspectRoll: function (_event, target) {
        return this.toggleRollItem(target.dataset.itemId, 'aspects')
      },
      toggleResourceRoll: function (_event, target) {
        return this.toggleRollItem(target.dataset.itemId, 'resources')
      },
      pickRatingRoll: function (_event, target) {
        if (this._rolling) return
        this.rollPool.selectRating(target.dataset.rating)
        return this.render()
      },
      quickPresence: function (_event, target) {
        if (this._rolling) return
        const pool = this.rollPool
        pool.presence = target.dataset.sense
        return this.executeSheetRoll(pool)
      },
      toggleMireCut: function (_event, target) {
        if (this._rolling) return
        const id = target.dataset.mireId
        this.rollPool.mire = this.rollPool.mire === id ? '' : id
        return this.render()
      },
      adjustCut: function (_event, target) {
        if (this._rolling) return
        this.rollPool.cut = Math.max(
          0,
          this.rollPool.cut + Number(target.dataset.change),
        )
        return this.render()
      },
      adjustAdvantage: function (_event, target) {
        if (this._rolling) return
        try {
          this.rollPool.adjustAdvantage(Number(target.dataset.change))
        } catch (error) {
          if (error.message !== 'bonusLimit') throw error
          ui.notifications.warn(
            game.i18n.localize(`wildsea.QUICKROLL.${error.message}`),
          )
        }
        return this.render()
      },
      executeRoll: function () {
        return this.executeSheetRoll(this.rollPool)
      },
      clearRoll: function () {
        if (this._rolling) return
        this._rollPool = new RollPoolComponent()
        return this.render()
      },
      track: function (event, target) {
        return this.adjustTrack(event, target, 1)
      },
      addItem: function (_event, target) {
        return this.addItem(target.dataset)
      },
      collapse: function (_event, target) {
        return this.toggleCollapsed(target.closest('.item').dataset.itemId)
      },
      editPlayerSlimItem: function (_event, target) {
        return this.editSlimItem(target.dataset.itemId, target.dataset.itemType)
      },
    },
  }

  get rollPool() {
    return (this._rollPool ??= new RollPoolComponent())
  }

  async pickRollSkill(event, target) {
    if (this._rolling) return
    const type = target.dataset.type === 'skill' ? 'skills' : 'languages'
    const key = target.dataset.value
    const pool = event.shiftKey ? new RollPoolComponent() : this.rollPool
    if (event.shiftKey) pool.edge = this.rollPool.edge
    pool.leaveRating()
    if (!event.shiftKey && pool.skill?.type === type && pool.skill.key === key)
      pool.skill = null
    else {
      pool.skill = { type, key }
      if (!pool.edge)
        pool.edge =
          WILDSEA.edges.find((edge) => this.actor.system.edges[edge] > 0) ?? ''
    }
    if (event.shiftKey) return this.executeSheetRoll(pool)
    return this.render()
  }

  async toggleRollItem(id, list) {
    if (this._rolling) return
    try {
      const pool = this.rollPool
      // a refused pick must also give back the base track roll it cleared
      const before = pool.clone()
      const selected = pool[list].includes(id)
      pool.toggle(list, id)
      if (!selected) {
        try {
          RollPoolValidator.validate(this.actor, pool)
        } catch (error) {
          this._rollPool = before
          throw error
        }
      }
    } catch (error) {
      if (!['bonusLimit', 'unavailable', 'notOwner'].includes(error.message))
        throw error
      ui.notifications.warn(
        game.i18n.localize(`wildsea.QUICKROLL.${error.message}`),
      )
    }
    return this.render()
  }

  async executeSheetRoll(pool) {
    if (this._rolling) return
    this._rolling = true
    const source = pool
    pool = pool.clone()
    let rolled = false
    try {
      RollPoolValidator.validate(this.actor, pool)
      const names = [...pool.aspects, ...pool.resources].map(
        (id) => this.actor.items.get(id).name,
      )
      const [roll, outcome] = await rollPool(pool.dice(this.actor))
      const spent = await ResourceCommitter.commit(this.actor, pool)
      rolled = true
      if (source === this.rollPool) this._rollPool = new RollPoolComponent()
      const marks = pool.rating ? ratingMarks(outcome.resultText) : 0
      const parts = [
        ...names,
        ...spent.map((name) =>
          game.i18n.localize('wildsea.QUICKROLL.boxMarked', { name }),
        ),
        ...(marks
          ? [
              game.i18n.localize('wildsea.QUICKROLL.ratingMarked', {
                rating: game.i18n.localize(`wildsea.${pool.rating}`),
              }),
            ]
          : []),
      ]
      const notes = { parts, atRisk: pool.resources.length > 0 }
      outcome.notes = rollNotes(notes, outcome.resultText)
      if (pool.presence)
        outcome.title = `${game.i18n.localize('wildsea.presence')}: ${game.i18n.localize(`wildsea.${pool.presence}`)}`
      await postRollCard(
        roll,
        outcome,
        ChatMessage.getSpeaker({ actor: this.actor }),
        {
          flags: {
            wildsea: { roll: sheetRollFlags(this.actor, pool, outcome, notes) },
          },
        },
      )
      if (marks)
        await TrackComponent.mark(
          this.actor,
          { itemType: 'rating', itemId: pool.rating },
          marks,
        )
      await this.render()
    } catch (error) {
      console.error('wildsea | Sheet roll failed', error)
      const key = ['notOwner', 'unavailable'].includes(error.message)
        ? error.message
        : rolled ? 'chatFailed' : 'rollFailed'
      ui.notifications.error(game.i18n.localize(`wildsea.QUICKROLL.${key}`))
      if (rolled) await this.render()
    } finally {
      this._rolling = false
    }
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    const actor = this.actor

    const enriched = Object.fromEntries(
      await Promise.all(
        Array.from(actor.items, async (item) => [
          item.id,
          await enrich(item.system.details),
        ]),
      ),
    )
    return Object.assign(context, {
      actor,
      // a copy: sheets add their sorted lists without touching the actor
      system: { ...actor.system },
      config: WILDSEA,
      enriched,
      enrichedDetails: await enrich(actor.system.description),
      showBurnTooltip: game.settings.get('wildsea', 'showBurnTooltip'),
      showAttributeTooltip: game.settings.get('wildsea', 'showAttributeTooltip'),
      quickRoll: ['player', 'ship', 'hazard'].includes(actor.type),
      rollState: {
        edge: this.rollPool.edge,
        skill: this.rollPool.skill,
        ranks: Object.fromEntries([
          ...(this.rollPool.edge ? [[`edge.${this.rollPool.edge}`, true]] : []),
          ...(this.rollPool.skill
            ? [[`${this.rollPool.skill.type.slice(0, -1)}.${this.rollPool.skill.key}`, true]]
            : []),
        ]),
        rating: this.rollPool.rating,
        aspects: Object.fromEntries(this.rollPool.aspects.map((id) => [id, true])),
        resources: Object.fromEntries(this.rollPool.resources.map((id) => [id, true])),
        blocked: this.rollPool.blocked(actor),
        advantage: this.rollPool.advantageDice,
        cut: this.rollPool.cut + this.rollPool.mireCut(actor),
        mireCut: this.rollPool.mireCut(actor),
        mires: (actor.system.mires ?? []).map((mire) => ({
          id: mire.id,
          text: mire.text,
          marked: mire.track?.value ?? 0,
          selected: mire.id === this.rollPool.mire,
        })),
        dice: this.rollPool.total(actor),
        bonuses: this.rollPool.bonuses,
      },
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

    if (RANKS[itemType]) {
      const [list, max] = RANKS[itemType]
      return TrackComponent.serialize(this.actor, () =>
        this.actor.update({
          [`system.${list}.${itemId}`]: clamp(
            (this.actor.system[list][itemId] || 0) + change,
            max(),
          ),
        }),
      )
    }
    return TrackComponent.mark(
      this.actor,
      { itemType, itemId },
      change,
      clickModifiers(event),
    )
  }
  async addEmbeddedDocument(itemData) {
    const docs = await this.actor.createEmbeddedDocuments('Item', [itemData])
    docs.forEach((item) => item.sheet.render({ force: true }))
  }

  slimList(itemType) {
    return foundry.utils.deepClone(this.actor.system[itemType] ?? [])
  }

  // Saves a slim list changed by `change` (null: nothing to save). Queued with
  // the track marks, and the list is read when its turn comes, so a mark made
  // meanwhile (by a click or a roll card) is kept.
  updateSlimList(itemType, change) {
    return TrackComponent.serialize(this.actor, () => {
      const items = change(this.slimList(itemType))
      if (items) return this.actor.update({ [`system.${itemType}`]: items })
    })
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

    return this.updateSlimList(itemType, (items) => [...items, slim])
  }

  async editSlimItem(itemId, itemType) {
    const item = this.slimList(itemType).find((i) => i.id === itemId)
    if (!item) return

    const data = await renderDialog(
      game.i18n.localize('wildsea.editSlim', {
        type: game.i18n.localize(`wildsea.${itemType}`),
      }),
      processSlimDialog,
      item,
    )
    if (data.cancelled || !data.text) return

    // the list as it is now: the dialog may have stayed open for a while
    return this.updateSlimList(itemType, (items) => {
      const entry = items.find((i) => i.id === itemId)
      if (!entry) return null
      entry.text = data.text
      return items
    })
  }

  async removeSlimItem(itemId, itemType) {
    return this.updateSlimList(itemType, (items) =>
      items.filter((i) => i.id !== itemId),
    )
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
    return this.updateSlimList(itemType, (items) =>
      moveNextTo(items, id, neighbours),
    )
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
