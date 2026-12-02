import { MAX_POOL, MAX_POOL_PARTS, rollPool } from './dice.js'
import { withDefaultTrackMax } from './helpers.js'

const MAX_ADVANTAGE = MAX_POOL_PARTS.advantage
const bonusTypes = new Set(['aspect', 'design', 'fitting', 'undercrew', 'attribute'])

// Transient state belongs to a sheet, never to the actor.
export class RollPoolComponent {
  constructor() {
    this.edge = ''
    this.skill = null
    this.rating = ''
    this.presence = ''
    this.aspects = []
    this.resources = []
    this.advantageDice = 0
    this.cut = 0
    // slim id of the mire the action works against: its marked boxes cut
    this.mire = ''
  }

  // Acting against a mire costs a cut equal to its marked boxes (rulebook,
  // "Gli Effetti del Fardello")
  mireCut(actor) {
    const mire = this.mire && actor.system.mires?.find((m) => m.id === this.mire)
    return mire ? Math.max(0, Number(mire.track?.value) || 0) : 0
  }

  get bonuses() {
    return this.aspects.length + this.resources.length + this.advantageDice
  }

  // A base track roll is one die per unmarked box: no edge, skill or
  // advantage (rulebook, "Tiro Tracciato Base")
  selectRating(rating) {
    this.rating = this.rating === rating ? '' : rating
    if (!this.rating) return
    this.edge = ''
    this.skill = null
    this.aspects = []
    this.resources = []
    this.advantageDice = 0
  }

  // Picking an edge, skill or advantage leaves the base track roll
  leaveRating() {
    this.rating = ''
    this.presence = ''
  }

  clone() {
    const copy = new RollPoolComponent()
    Object.assign(copy, this, {
      skill: this.skill && { ...this.skill },
      aspects: [...this.aspects],
      resources: [...this.resources],
    })
    return copy
  }

  toggle(list, id) {
    const entries = this[list]
    if (!Array.isArray(entries) || !id) throw new Error('Invalid pool selection')
    const index = entries.indexOf(id)
    if (index >= 0) entries.splice(index, 1)
    else {
      if (this.bonuses >= MAX_ADVANTAGE) throw new Error('bonusLimit')
      this.leaveRating()
      entries.push(id)
    }
  }

  adjustAdvantage(change) {
    if (change > 0 && this.bonuses >= MAX_ADVANTAGE) throw new Error('bonusLimit')
    if (change > 0) this.leaveRating()
    this.advantageDice = Math.max(
      0,
      Math.min(MAX_ADVANTAGE, this.advantageDice + change),
    )
  }

  dice(actor) {
    const cut = this.cut + this.mireCut(actor)
    const rating = this.rating && actor.system.ratings?.[this.rating]
    if (rating || this.presence) {
      const unmarked = rating ? Math.max(0, rating.max - rating.value) : 0
      return {
        rating: this.rating,
        ratingDice: Math.min(MAX_POOL, unmarked + (this.presence ? 1 : 0)),
        cut,
      }
    }

    const skillDice = this.skill
      ? Math.min(
          MAX_POOL_PARTS.skill,
          Math.max(0, Number(actor.system[this.skill.type]?.[this.skill.key] ?? 0)),
        )
      : 0
    const advantage = Math.min(MAX_ADVANTAGE, this.bonuses)
    return {
      edge: this.edge,
      edgeDice: this.edge && actor.system.edges?.[this.edge] > 0 ? 1 : 0,
      skillType: this.skill?.type.slice(0, -1),
      skillKey: this.skill?.key,
      skillDice,
      advantageDice: advantage,
      advantage,
      cut,
    }
  }

  total(actor) {
    const dice = this.dice(actor)
    return Math.min(
      MAX_POOL,
      (dice.edgeDice ?? 0) +
        (dice.skillDice ?? 0) +
        (dice.ratingDice ?? 0) +
        (dice.advantageDice ?? 0),
    )
  }
}

export class WildseaDiceEngine {
  static async roll(pool, actor) {
    return rollPool(pool.dice(actor))
  }
}

export class RollPoolValidator {
  static validate(actor, pool) {
    if (!actor.isOwner) throw new Error('notOwner')
    for (const id of pool.aspects) {
      const item = actor.items.get(id)
      if (!item || !bonusTypes.has(item.type) ||
          (item.type === 'attribute' && item.system.type !== 'aspect'))
        throw new Error('unavailable')
      const track =
        item.type === 'attribute' && ['hazard', 'raider'].includes(actor.type)
          ? withDefaultTrackMax(item.system.track)
          : item.system.track
      if (['aspect', 'undercrew'].includes(item.type) &&
          (!track || track.max <= 0 || track.value >= track.max))
        throw new Error('unavailable')
      if (track?.max > 0 && track.value >= track.max)
        throw new Error('unavailable')
    }
    for (const id of pool.resources) {
      const item = actor.items.get(id)
      if (!item || item.type !== 'resource' || item.system.used)
        throw new Error('unavailable')
    }
  }
}
