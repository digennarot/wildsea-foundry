import { renderTemplate } from './helpers.js'

export const addDiceColor = (
  dice3d,
  name,
  description,
  color,
  text = '#f9f9f9',
  outline = '#2d2a2b',
) => {
  const commonDice = {
    category: 'Wildsea',
    foreground: text,
    visibility: 'visible',
    font: 'Teko',
    material: 'wood',
    texture: 'wood',
  }

  dice3d.addColorset(
    {
      ...commonDice,
      name,
      description,
      background: color,
      edge: color,
      outline,
    },
    'default',
  )
}

// A pool is at most six dice: one edge, a skill or language of up to three
// ranks and up to two advantage dice (rulebook, "Formare una Riserva di Dadi")
export const MAX_POOL = 6
export const MAX_POOL_PARTS = Object.freeze({ edge: 1, skill: 3, advantage: 2 })

const whole = (value, max) =>
  Math.min(max, Math.max(0, Math.trunc(Number(value)) || 0))

// A pool with nothing to draw on (no dice, or every die cut) rolls one die,
// and a triumph counts as a conflict: nothing else changes.
export const isDesperate = (dice, cut) => dice - cut <= 0

// Reads a rolled pool: drops the `cut` highest results, then takes the
// highest die left; doubles among the kept dice are a twist.
export const readPool = (rolled, cut, { desperate = false } = {}) => {
  if (!rolled.length) throw new RangeError('Cannot read an empty dice pool')

  const cutCount = desperate ? 0 : Math.max(0, Math.trunc(Number(cut) || 0))
  if (cutCount >= rolled.length)
    throw new RangeError('Cut removes every result; roll a desperate die')

  const byValue = rolled
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value)
  // a negative cut would slice from the end and cut all but the lowest die
  const cutIndexes = new Set(
    byValue.slice(0, cutCount).map((die) => die.index),
  )
  const kept = rolled.filter((_value, index) => !cutIndexes.has(index))

  const highest = Math.max(...kept)
  const twist = new Set(kept).size < kept.length
  const topIndex = rolled.findIndex(
    (value, index) => value === highest && !cutIndexes.has(index),
  )

  let outcome = 'disaster'
  if (highest === 6) outcome = desperate ? 'conflict' : 'triumph'
  else if (highest >= 4) outcome = 'conflict'

  return { cutIndexes, highest, twist, topIndex, outcome }
}

// Dice of a chat card: the kept dice highest first (so the one that counts
// leads), then the cut ones; kept doubles are marked as the twist
export const cardDice = (rolled, cutIndexes, topIndex) => {
  const all = rolled.map((value, index) => ({ value, index }))
  const kept = all.filter((d) => !cutIndexes.has(d.index))
  const count = (value) => kept.filter((d) => d.value === value).length
  const die = (d, cut) => ({
    value: d.value,
    cut,
    top: !cut && d.index === topIndex,
    twin: !cut && count(d.value) > 1,
  })
  return [
    ...kept.sort((a, b) => b.value - a.value).map((d) => die(d, false)),
    ...all.filter((d) => cutIndexes.has(d.index)).map((d) => die(d, true)),
  ]
}

const PIPS = {
  1: [[2, 2]],
  2: [[1, 1], [3, 3]],
  3: [[1, 1], [2, 2], [3, 3]],
  4: [[1, 1], [3, 1], [1, 3], [3, 3]],
  5: [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]],
  6: [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]],
}

// A d6 face: pips placed on a 3×3 grid by the CSS. Spans, not SVG, because
// Foundry strips SVG from the content of chat messages
export const dieFace = (value) =>
  `<span class="die-face" aria-hidden="true">${(PIPS[value] ?? [])
    .map(([column, row]) => `<i class="pip r${row} c${column}"></i>`)
    .join('')}</span>`

export const rollPool = async (dicePool) => {
  // every source keeps to its own limit, and the pool to six dice
  const totalDice = Math.min(
    MAX_POOL,
    whole(dicePool.edgeDice, MAX_POOL_PARTS.edge) +
      whole(dicePool.skillDice, MAX_POOL_PARTS.skill) +
      whole(dicePool.advantageDice, MAX_POOL_PARTS.advantage) +
      whole(dicePool.ratingDice, MAX_POOL),
  )

  // forms let a negative cut through: with no dice it would roll "0d6"
  dicePool.cut = Math.max(0, parseInt(dicePool.cut) || 0)

  const zeroDice = isDesperate(totalDice, dicePool.cut)
  const cut = zeroDice ? 0 : dicePool.cut

  let formula = zeroDice ? '1d6' : `${totalDice}d6`
  if (cut > 0) formula += `dh${cut}`
  formula += 'kh'

  const roll = await new Roll(formula).evaluate()

  const rolled = roll.dice[0].results.map((r) => r.result)
  const { cutIndexes, highest, twist, topIndex, outcome } = readPool(
    rolled,
    cut,
    { desperate: zeroDice },
  )

  const results = rolled
    .map((result, index) => ({
      result,
      cut: cutIndexes.has(index),
      max: index === topIndex,
    }))
    .sort((a, b) => a.result - b.result)

  let displayFormula = `${totalDice}d6`
  if (dicePool.cut > 0)
    displayFormula += ` ${game.i18n.localize('wildsea.cut')} ${dicePool.cut}`
  if (zeroDice) displayFormula += ' => 1d6'

  return [
    roll,
    {
      dicePool,
      results,
      dice: cardDice(rolled, cutIndexes, topIndex),
      // kept so a card can be read again with another cut
      rolled,
      desperate: zeroDice,
      twist,
      total: highest,
      displayFormula,
      resultText: outcome,
    },
  ]
}

// Posts a roll to chat as the standard roll card: one place for the card,
// the attached roll (so Dice So Nice! can animate it) and the dice sound.
// `extra` adds fields such as flavor or flags.
export const postRollCard = async (roll, outcome, speaker, extra = {}) =>
  ChatMessage.create(
    {
      author: game.user.id,
      speaker,
      content: await renderTemplate('systems/wildsea/templates/chat/roll.hbs', outcome),
      rolls: [roll],
      sound: CONFIG.sounds.dice,
      ...extra,
    },
    // unlike Roll#toMessage, create() ignores the mode picked in the chat
    { messageMode: game.settings.get('core', 'messageMode') },
  )
