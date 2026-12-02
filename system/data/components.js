// Schema components: each returns the fields of one game concept, and the
// data models in models.js are composed from them instead of inheriting.
const f = foundry.data.fields

export const num = (initial = 0) =>
  new f.NumberField({ required: true, nullable: false, initial, min: 0 })
export const text = (initial = '') =>
  new f.StringField({ required: true, blank: true, initial })
const html = () => new f.HTMLField({ required: true, blank: true })

/** A track of boxes: `value` marked, `burn` burned, `max` boxes. */
export const track = (max = 0, { burn = true } = {}) =>
  new f.SchemaField({
    value: num(),
    ...(burn ? { burn: num() } : {}),
    max: num(max),
  })

/** Rich-text body of an item, collapsible on the actor sheet. */
export const details = () => ({
  details: html(),
  collapsed: new f.BooleanField({ initial: false }),
})

/**
 * A list of "slim items" stored on the actor (drives, mires, senses…).
 * With `trackMax` every entry has its own track (mires, reputations); the
 * chat card only draws a track for entries that have one.
 */
export const slimList = ({ trackMax = null, burn = true } = {}) =>
  new f.ArrayField(
    new f.SchemaField({
      id: text(),
      text: text(),
      subtype: new f.StringField({ required: false, blank: true }),
      ...(trackMax === null ? {} : { track: track(trackMax, { burn }) }),
    }),
  )

// every rating is stored; depth is only shown when the setting is on
const RATINGS = ['armour', 'saws', 'seals', 'speed', 'stealth', 'tilt', 'depth']

/** Ship ratings, each a track of `max` boxes. */
export const ratings = (max) =>
  new f.SchemaField(Object.fromEntries(RATINGS.map((r) => [r, track(max)])))

/** Rating changes a ship part brings to its ship (may be negative). */
export const ratingMods = () => ({
  ratingMods: new f.ArrayField(
    new f.SchemaField({
      id: text(),
      rating: text(),
      value: new f.NumberField({ required: true, nullable: false, initial: 0 }),
    }),
  ),
})

/** A map of named ranks (edges, skills, languages). */
export const ranks = (names, initial = {}, max = null) =>
  new f.SchemaField(
    Object.fromEntries(
      names.map((n) => [
        n,
        new f.NumberField({
          required: true,
          nullable: false,
          initial: initial[n] ?? 0,
          min: 0,
          ...(max === null ? {} : { max }),
        }),
      ]),
    ),
  )

/** The five senses through which a hazard makes its presence felt. */
export const presence = () =>
  Object.fromEntries(
    ['sight', 'sound', 'smell', 'taste', 'touch'].map((s) => [s, slimList()]),
  )

/** Narrative profile of a hazard or raider. */
export const hazardProfile = () => ({
  type: text(),
  size: text(),
  traits: text(),
  description: html(),
})
