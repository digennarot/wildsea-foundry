import { cardDice, readPool } from './dice.js'
import { clamp, renderTemplate } from './helpers.js'
import { ResourceCommitter } from './roll_pool.js'
import { TrackComponent } from './track_component.js'

const FLAG = 'roll'
const CARD = 'systems/wildsea/templates/chat/roll.hbs'
const ACTIONS = 'systems/wildsea/templates/chat/roll_actions.hbs'

// Notes under the dice: what the roll drew on, and the risk to resources
// that only a disaster brings (so it follows the result when it changes)
export const rollNotes = ({ parts = [], atRisk = false }, result) =>
  [
    ...parts,
    ...(atRisk && result === 'disaster'
      ? [game.i18n.localize('wildsea.QUICKROLL.resourcesAtRisk')]
      : []),
  ].join(' · ')

/**
 * What a sheet roll keeps on its chat card so the card can offer actions
 * afterwards. Only a roll that can be read again takes a new cut: a base
 * track roll has already marked its track, and a pool reduced to one die
 * has nothing left to cut.
 */
export const sheetRollFlags = (actor, pool, outcome, notes) => ({
  actorUuid: actor.uuid,
  outcome,
  notes,
  resources: [...pool.resources],
  adjustable: !pool.rating && !outcome.desperate && outcome.rolled.length > 1,
  // cuts are declared before the roll: after it, only the Firefly may lower
  // the cut below the one declared
  declaredCut: outcome.dicePool.cut ?? 0,
  marked: [],
})

// the lowest cut the current user may give a card
export const cutFloor = (flags) =>
  game.user.isGM || flags.declaredCut === undefined
    ? (flags.outcome.dicePool.mireCut ?? 0)
    : flags.declaredCut

/** The card of a roll read again with another cut (never all the dice). */
export const recut = (outcome, cut, floor = outcome.dicePool.mireCut ?? 0) => {
  const { rolled } = outcome
  const next = clamp(Math.trunc(cut) || 0, rolled.length - 1, floor)
  const { cutIndexes, highest, twist, topIndex, outcome: result } = readPool(
    rolled,
    next,
  )
  return {
    ...outcome,
    dice: cardDice(rolled, cutIndexes, topIndex),
    total: highest,
    twist,
    resultText: result,
    dicePool: { ...outcome.dicePool, cut: next },
    displayFormula:
      `${rolled.length}d6` +
      (next > 0 ? ` ${game.i18n.localize('wildsea.cut')} ${next}` : ''),
  }
}

const controls = (flags, actor) => {
  const cut = flags.outcome.dicePool.cut ?? 0
  return {
    cut: flags.adjustable && {
      value: cut,
      canLess: cut > cutFloor(flags),
      canMore: cut < flags.outcome.rolled.length - 1,
    },
    disaster: flags.outcome.resultText === 'disaster',
    resources: flags.resources
      .map((id) => actor.items.get(id))
      .filter(Boolean)
      .map((item) => ({
        id: item.id,
        name: item.name,
        used: item.system.used,
      })),
    targets: TrackComponent.targets(actor),
    marked: flags.marked,
  }
}

const reread = async (message, flags, change) => {
  const outcome = recut(
    flags.outcome,
    flags.outcome.dicePool.cut + change,
    cutFloor(flags),
  )
  outcome.notes = rollNotes(flags.notes, outcome.resultText)
  await message.update({
    content: await renderTemplate(CARD, outcome),
    [`flags.wildsea.${FLAG}.outcome`]: outcome,
  })
}

const markBox = async (message, flags, actor, ref) => {
  const index = ref.indexOf(':')
  const target = { itemType: ref.slice(0, index), itemId: ref.slice(index + 1) }
  const label = TrackComponent.targets(actor)
    .flatMap((group) => group.options)
    .find((option) => option.ref === ref)?.label
  if (!(await TrackComponent.mark(actor, target, 1)))
    return ui.notifications.warn(game.i18n.localize('wildsea.ROLLCARD.nothingToMark'))
  await message.setFlag('wildsea', FLAG, {
    ...flags,
    marked: [...flags.marked, { ...target, label: label ?? target.itemId }],
  })
}

const unmarkBox = async (message, flags, actor, index) => {
  const entry = flags.marked[index]
  if (!entry) return
  await TrackComponent.mark(actor, entry, -1)
  await message.setFlag('wildsea', FLAG, {
    ...flags,
    marked: flags.marked.filter((_entry, i) => i !== index),
  })
}

const onAction = async (message, actor, button, footer) => {
  const flags = message.getFlag('wildsea', FLAG)
  switch (button.dataset.rollAction) {
    case 'cut':
      return reread(message, flags, Number(button.dataset.change))
    case 'resource': {
      const item = actor.items.get(button.dataset.itemId)
      if (item)
        return ResourceCommitter.setUsed(actor, [item.id], !item.system.used)
      return
    }
    case 'mark': {
      const ref = footer.querySelector('select')?.value
      if (ref) return markBox(message, flags, actor, ref)
      return
    }
    case 'unmark':
      return unmarkBox(message, flags, actor, Number(button.dataset.index))
  }
}

const drawActions = async (message, actor, card) => {
  // the hook is not awaited: a second render may have added the actions
  const html = await renderTemplate(
    ACTIONS,
    controls(message.getFlag('wildsea', FLAG), actor),
  )
  card.querySelector(':scope > .roll-actions')?.remove()
  card.insertAdjacentHTML('beforeend', html)
  const footer = card.querySelector(':scope > .roll-actions')
  footer.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-roll-action]')
    if (!button || footer.inert) return
    event.preventDefault()
    // a double click must not run an action twice
    footer.inert = true
    try {
      await onAction(message, actor, button, footer)
      // spending a resource changes no message: draw its state again
      if (button.dataset.rollAction === 'resource')
        await drawActions(message, actor, card)
    } catch (error) {
      console.error('wildsea | Roll card action failed', error)
      ui.notifications.error(game.i18n.localize('wildsea.ROLLCARD.failed'))
    } finally {
      footer.inert = false
    }
  })
}

// Actions after the roll, drawn from the state of the actor when the card is
// shown: the owner of the card can read the dice again with another cut,
// spend or give back the resources used, and mark (or undo) a box.
export const setupRollCard = () => {
  Hooks.on('renderChatMessageHTML', async (message, html) => {
    const flags = message.getFlag('wildsea', FLAG)
    if (!flags || (!message.isAuthor && !message.isOwner)) return
    const actor = await fromUuid(flags.actorUuid)
    const card = html.querySelector('.wildsea-roll')
    if (actor?.isOwner && card) await drawActions(message, actor, card)
  })
}
