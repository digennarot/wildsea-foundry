import { WILDSEA } from '../config.js'
import { CREATION_CATALOG, startingRankMax } from './creation-catalog.js'

const { DataModel } = foundry.abstract
const f = foundry.data.fields
const ranks = (keys, initial = {}) =>
  new f.SchemaField(
    Object.fromEntries(
      keys.map((key) => [
        key,
        new f.NumberField({
          required: true,
          nullable: false,
          initial: initial[key] ?? 0,
          min: 0,
        }),
      ]),
    ),
  )

export class CharacterDraftModel extends DataModel {
  static defineSchema() {
    return {
      name: new f.StringField({ required: true, blank: true, initial: '' }),
      mode: new f.StringField({
        required: true,
        initial: 'novice',
        choices: ['novice', 'veteran'],
      }),
      bloodline: new f.StringField({ required: true, blank: true, initial: '' }),
      origin: new f.StringField({ required: true, blank: true, initial: '' }),
      post: new f.StringField({ required: true, blank: true, initial: '' }),
      appearance: new f.StringField({ required: true, blank: true, initial: '' }),
      edges: ranks(WILDSEA.edges),
      skills: ranks(WILDSEA.skills),
      languages: ranks(WILDSEA.languages, { lowSour: 3 }),
      aspects: new f.ArrayField(
        new f.StringField({ required: true, blank: false }),
      ),
      resources: new f.ArrayField(
        new f.StringField({ required: true, blank: false }),
      ),
      drives: new f.ArrayField(
        new f.StringField({ required: true, blank: false }),
      ),
      mires: new f.ArrayField(
        new f.StringField({ required: true, blank: false }),
      ),
    }
  }

  get budget() {
    return CREATION_CATALOG.modes[this.mode] ?? CREATION_CATALOG.modes.novice
  }

  get edgeSpent() {
    return Object.values(this.edges).reduce((sum, rank) => sum + rank, 0)
  }

  get rankSpent() {
    const paidLanguages = Object.entries(this.languages)
      .filter(([language]) => language !== 'lowSour')
      .map(([, rank]) => rank)
    return [...Object.values(this.skills), ...paidLanguages].reduce(
      (sum, rank) => sum + rank,
      0,
    )
  }

  get budgets() {
    return {
      edges: { spent: this.edgeSpent, total: this.budget.edges },
      ranks: { spent: this.rankSpent, total: this.budget.ranks },
      aspects: { spent: this.aspects.length, total: this.budget.aspects },
      resources: { spent: this.resources.length, total: this.budget.resources },
    }
  }

  adjustRank(section, key, delta) {
    const values = this[section]
    if (!['edges', 'skills', 'languages'].includes(section) || !(key in values))
      return false
    const minimum = section === 'languages' && key === 'lowSour' ? 3 : 0
    const maximum = startingRankMax(this.budget, section, key)
    const current = values[key]
    const next = Math.max(minimum, Math.min(maximum, current + delta))
    if (next === current) return false
    const available =
      section === 'edges'
        ? this.budget.edges - this.edgeSpent
        : this.budget.ranks - this.rankSpent
    if (delta > 0 && available <= 0) return false
    this.updateSource({ [section]: { ...values, [key]: next } })
    return true
  }

  toggle(kind, uuid, maximum) {
    if (!['aspects', 'resources', 'drives', 'mires'].includes(kind)) return false
    const current = [...this[kind]]
    const index = current.indexOf(uuid)
    if (index >= 0) current.splice(index, 1)
    else {
      if (current.length >= maximum) return false
      current.push(uuid)
    }
    this.updateSource({ [kind]: current })
    return true
  }

  validateDraft(registry) {
    const errors = []
    if (!this.name.trim()) errors.push('name')
    for (const kind of ['bloodline', 'origin', 'post'])
      if (!registry.backgroundFor(kind, this[kind])) errors.push(kind)
    for (const key of ['edges', 'ranks', 'aspects', 'resources']) {
      if (this.budgets[key].spent !== this.budgets[key].total) errors.push(key)
    }
    if (new Set(this.aspects).size !== this.aspects.length) errors.push('aspects')
    if (new Set(this.resources).size !== this.resources.length) errors.push('resources')
    if (this.drives.length !== 3) errors.push('drives')
    if (this.mires.length !== 3) errors.push('mires')
    const selectionOptions = {
      aspects: registry.aspectOptions(this),
      resources: registry.resourceOptions(this),
      drives: registry.driveOptions(this, 'drive'),
      mires: registry.driveOptions(this, 'mire'),
    }
    for (const [kind, options] of Object.entries(selectionOptions)) {
      const available = new Set(options.map((item) => item.uuid))
      if (this[kind].some((uuid) => !available.has(uuid))) errors.push(kind)
    }
    if (Object.values(this.edges).some((rank) => rank > WILDSEA.edgeMax)) errors.push('edges')
    if (this.languages.lowSour !== 3) errors.push('ranks')
    if (
      Object.entries(this.skills).some(
        ([key, rank]) => rank > startingRankMax(this.budget, 'skills', key),
      ) ||
      Object.entries(this.languages).some(
        ([key, rank]) => rank > startingRankMax(this.budget, 'languages', key),
      )
    )
      errors.push('ranks')
    return [...new Set(errors)]
  }
}

