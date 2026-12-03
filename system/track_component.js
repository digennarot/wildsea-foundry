import { markTrack, withDefaultTrackMax } from './helpers.js'

const queues = new WeakMap()
const ADVERSARIES = ['hazard', 'raider']

// The marks of every track an actor keeps: ship ratings, slim lists with a
// track (mires, reputations) and item tracks. Sheets and chat cards go
// through here so a track is never changed in two places.
export class TrackComponent {
  static isFull(track) {
    return track?.max > 0 && track.value >= track.max
  }

  // The track of an item as it is played: hazard and raider aspects ship
  // without one and are played as short tracks.
  static itemTrack(actor, item) {
    const adversaryAspect =
      item.type === 'attribute' &&
      item.system.type === 'aspect' &&
      ADVERSARIES.includes(actor.type)
    return adversaryAspect
      ? withDefaultTrackMax(item.system.track)
      : item.system.track
  }

  // Updates of one actor run one after another: two quick clicks must not
  // both start from the value the first one is still writing.
  static serialize(actor, task) {
    const run = (queues.get(actor) ?? Promise.resolve()).then(task)
    queues.set(actor, run.catch(() => {}))
    return run
  }

  /**
   * Marks (change > 0) or clears (change < 0) a box. `itemType` is "rating",
   * the name of a slim list (mires…) or anything else for an item id.
   * Resolves to whether a box really changed.
   */
  static mark(actor, { itemType, itemId }, change, burn = false) {
    return this.serialize(actor, () => apply(actor, itemType, itemId, change, burn))
  }

  /** What a card may mark: tracks with room left, grouped for a select. */
  static targets(actor) {
    const groups = {}
    const add = (group, itemType, id, label, track) => {
      if (!(track?.max > 0) || this.isFull(track)) return
      ;(groups[group] ??= []).push({ ref: `${itemType}:${id}`, label })
    }
    for (const item of actor.items.values()) {
      if (item.type === 'temporaryTrack')
        add('wildsea.temporaryTracks', item.type, item.id, item.name, item.system.track)
      else if (['aspect', 'undercrew', 'shipPart'].includes(item.type) ||
          (item.type === 'attribute' && item.system.type === 'aspect'))
        add(
          item.type === 'shipPart' ? 'wildsea.NAVAL.parts' : 'wildsea.aspects',
          item.type,
          item.id,
          item.name,
          this.itemTrack(actor, item),
        )
    }
    for (const mire of actor.system.mires ?? [])
      add('wildsea.mires', 'mires', mire.id, mire.text, mire.track)
    for (const [rating, track] of Object.entries(actor.system.ratings ?? {}))
      add('wildsea.ratings', 'rating', rating, rating, track)
    return Object.entries(groups).map(([group, options]) => ({ group, options }))
  }
}

const changed = (track, marked) =>
  marked.value !== track.value || marked.burn !== (track.burn ?? 0)

const apply = async (actor, itemType, itemId, change, burn) => {
  if (itemType === 'rating') {
    const track = actor.system.ratings?.[itemId]
    if (!track) return false
    const marked = markTrack({ ...track, max: track.max || 6 }, change, burn)
    if (!changed(track, marked)) return false
    await actor.update({ [`system.ratings.${itemId}`]: marked })
    return true
  }

  if (Array.isArray(actor.system[itemType])) {
    const items = foundry.utils.deepClone(actor.system[itemType])
    const item = items.find((i) => i.id === itemId)
    if (!item?.track) return false
    const marked = markTrack(item.track, change, burn)
    if (!changed(item.track, marked))
      return false
    Object.assign(item.track, marked)
    await actor.update({ [`system.${itemType}`]: items })
    return true
  }

  const item = actor.items.get(itemId)
  if (!item?.system.track) return false
  const track = TrackComponent.itemTrack(actor, item)
  const marked = markTrack(track, change, burn)
  if (!changed(track, marked)) return false
  await actor.updateEmbeddedDocuments('Item', [
    { _id: item.id, 'system.track': { ...track, ...marked } },
  ])
  return true
}
