import { MAX_POOL, MAX_POOL_PARTS, rollPool } from './dice.js'
import { markTrack } from './helpers.js'
import { TrackComponent } from './track_component.js'

const MAX_ADVANTAGE = MAX_POOL_PARTS.advantage
const bonusTypes = new Set([
  'aspect',
  'design',
  'fitting',
  'undercrew',
  'attribute',
  'temporaryTrack',
])
// these are nothing without a track to mark
const needTrack = new Set(['aspect', 'undercrew', 'temporaryTrack'])

// Only temporary tracks explicitly labelled Bonus act as advantages.
// Injuries, projects and creations are tracks too, but do not grant dice.
const isTemporaryBonus = (item) =>
  item?.type !== 'temporaryTrack' ||
  ['bonus', 'advantage'].includes(
    String(item.system.type ?? '').trim().toLowerCase(),
  )

// An aspect, ship item or bonus that cannot give advantage: not a source at
// all, or with a track that is full (rulebook, "Aspetti: Tracciato")
const bonusUnavailable = (actor, item) => {
  if (!item || !bonusTypes.has(item.type)) return true
  if (item.type === 'attribute' && item.system.type !== 'aspect') return true
  if (!isTemporaryBonus(item)) return true
  const track = TrackComponent.itemTrack(actor, item)
  if (needTrack.has(item.type) && !(track?.max > 0)) return true
  return TrackComponent.isFull(track)
}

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

  // Ids the sheet shows as unusable: spent resources and full tracks. A
  // pick already made stays clickable, so it can be given back.
  blocked(actor) {
    const blocked = {}
    for (const [id, item] of actor.items.entries()) {
      if (this.aspects.includes(id) || this.resources.includes(id)) continue
      if (item.type === 'resource' && item.system.used)
        blocked[id] = 'used'
      else if (item.type === 'temporaryTrack' && !isTemporaryBonus(item))
        blocked[id] = 'notBonus'
      else if (bonusTypes.has(item.type) && bonusUnavailable(actor, item))
        blocked[id] = 'fullTrack'
    }
    return blocked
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
    const mireCut = this.mireCut(actor)
    const cut = this.cut + mireCut
    const rating = this.rating && actor.system.ratings?.[this.rating]
    if (rating || this.presence) {
      const unmarked = rating ? Math.max(0, rating.max - rating.value) : 0
      return {
        rating: this.rating,
        ratingDice: Math.min(MAX_POOL, unmarked + (this.presence ? 1 : 0)),
        cut,
        mireCut,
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
      mireCut,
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
    for (const id of pool.aspects)
      if (bonusUnavailable(actor, actor.items.get(id)))
        throw new Error('unavailable')
    for (const id of pool.resources) {
      const item = actor.items.get(id)
      if (!item || item.type !== 'resource' || item.system.used)
        throw new Error('unavailable')
    }
  }
}

// What a roll spends once it is made, in one update of the actor's items.
// A bonus (a temporary track) loses a box every time it is used (rulebook,
// "Bonus"); aspects keep theirs, as they are only marked by damage.
export class ResourceCommitter {
  static async commit(actor, pool) {
    const spent = pool.aspects
      .map((id) => actor.items.get(id))
      .filter(
        (item) => item?.type === 'temporaryTrack' && isTemporaryBonus(item),
      )
    if (!spent.length) return []
    await TrackComponent.serialize(actor, () =>
      actor.updateEmbeddedDocuments(
        'Item',
        spent.map((item) => ({
          _id: item.id,
          'system.track.value': markTrack(item.system.track, 1, false).value,
        })),
      ),
    )
    return spent.map((item) => item.name)
  }

  // A resource used up, or given back after a mistake
  static setUsed(actor, ids, used) {
    return TrackComponent.serialize(actor, () =>
      actor.updateEmbeddedDocuments(
        'Item',
        ids.map((_id) => ({ _id, 'system.used': used })),
      ),
    )
  }
}
