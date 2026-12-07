import { WILDSEA } from '../config.js'
import { CREATION_CATALOG, normalizeTag, startingRankMax } from './creation-catalog.js'

const pick = (items) => items[Math.floor(Math.random() * items.length)]

// A spread copy would drop the model's getters (budget, edgeSpent...), so derive from the draft instead
const withChanges = (draft, changes) => {
  const derived = Object.create(draft)
  for (const [key, value] of Object.entries(changes))
    Object.defineProperty(derived, key, { value, enumerable: true, writable: true })
  return derived
}

const score = (candidate, tags) =>
  (candidate.synergyTags ?? []).filter((tag) => tags.has(tag)).length

const pickScored = (items, tags, excluded = new Set()) => {
  const available = items.filter((item) => !excluded.has(item.uuid))
  if (!available.length) return null
  const weighted = available.map((item) => ({
    item,
    weight: 1 + score(item, tags) * 2,
  }))
  const total = weighted.reduce((sum, entry) => sum + entry.weight, 0)
  let target = Math.random() * total
  for (const entry of weighted) {
    target -= entry.weight
    if (target <= 0) return entry.item
  }
  return weighted.at(-1).item
}

export class SuggestionEngine {
  static suggestName(draft = {}) {
    const bloodline = normalizeTag(draft.bloodline)
    const language = {
      ardente: 'lowSour',
      ardent: 'lowSour',
      corazzata: 'cthonic',
      ironbound: 'cthonic',
      ektus: 'saprekk',
      falenide: 'knock',
      mothryn: 'knock',
      gau: 'gaudimm',
      ketra: 'cthonic',
      tzelicrae: 'knock',
    }[bloodline]
    const syllables = WILDSEA.nameSyllables[language] ?? WILDSEA.nameSyllables.lowSour
    return `${pick(syllables)}${pick(syllables)}${Math.random() < 0.35 ? pick(syllables) : ''}`
  }

  static suggestAppearance(draft, registry) {
    const base = game.i18n.localize('wildsea.GENERATOR.appearanceSuggestion', {
      bloodline: draft.bloodline,
      origin: draft.origin,
      post: draft.post,
    })
    const aspect = draft.aspects
      ?.map((uuid) => registry?.aspects.get(uuid.split('.').at(-1)))
      .filter(Boolean)[0]
    if (!aspect) return base
    return `${base} ${game.i18n.localize('wildsea.GENERATOR.appearanceAspect', {
      aspect: aspect.name,
    })}`
  }

  static suggestEdges(draft) {
    const tags = this.tagsForDraft(draft)
    const edges = [...WILDSEA.edges].sort(
      (a, b) =>
        this.tagScore(CREATION_CATALOG.edgeTags[b], tags) -
        this.tagScore(CREATION_CATALOG.edgeTags[a], tags),
    )
    const result = Object.fromEntries(WILDSEA.edges.map((edge) => [edge, 0]))
    for (const edge of edges.slice(0, draft.budget.edges)) result[edge] = 1
    return result
  }

  static suggestRanks(draft) {
    const tags = this.tagsForDraft(draft)
    const result = {
      skills: Object.fromEntries(WILDSEA.skills.map((skill) => [skill, 0])),
      languages: Object.fromEntries(WILDSEA.languages.map((language) => [language, 0])),
    }
    result.languages.lowSour = 3

    const choices = [
      ...WILDSEA.skills.map((key) => ({
        section: 'skills',
        key,
        score: this.tagScore(CREATION_CATALOG.skillTags[key], tags),
      })),
      ...WILDSEA.languages.filter((key) => key !== 'lowSour').map((key) => ({
        section: 'languages',
        key,
        score: this.tagScore(CREATION_CATALOG.languageTags[key] ?? [], tags),
      })),
    ].map((choice) => ({ ...choice, score: choice.score + Math.random() * 0.45 }))
    for (let point = 0; point < draft.budget.ranks; point++) {
      const available = choices
        .filter(
          (entry) =>
            result[entry.section][entry.key] <
            startingRankMax(draft.budget, entry.section, entry.key),
        )
        .sort(
          (a, b) =>
            b.score / (1 + result[b.section][b.key]) -
            a.score / (1 + result[a.section][a.key]),
        )
      const choice = available[0]
      if (!choice) break
      result[choice.section][choice.key]++
    }
    return result
  }

  // each pick adds its tags, so later picks go with the ones before
  static suggestAspects(draft, registry) {
    return this.pickUnique(
      registry.aspectOptions(draft),
      this.tagsForDraft(draft, registry),
      draft.budget.aspects,
      { grow: true },
    )
  }

  static suggestResources(draft, registry) {
    return this.pickUnique(
      registry.resourceOptions(draft),
      this.tagsForDraft(draft, registry),
      draft.budget.resources,
      { grow: true },
    )
  }

  static suggestNarrative(draft, registry) {
    const drives = registry.driveOptions(draft, 'drive')
    const mires = registry.driveOptions(draft, 'mire')
    const tags = this.tagsForDraft(draft, registry)
    return {
      drives: this.pickUnique(drives, tags, 3),
      mires: this.pickUnique(mires, tags, 3),
    }
  }

  static randomizeAll(draft, registry) {
    const chooseBackground = (kind) =>
      pick(registry.backgrounds.filter((item) => item.kind === kind))?.name ?? ''
    const backgrounds = {
      bloodline: chooseBackground('bloodline'),
      origin: chooseBackground('origin'),
      post: chooseBackground('post'),
    }
    const suggestedDraft = withChanges(draft, backgrounds)
    const ranks = this.suggestRanks(suggestedDraft)
    const withRanks = withChanges(suggestedDraft, ranks)
    const aspects = this.suggestAspects(withRanks, registry)
    const withAspects = withChanges(withRanks, { aspects })
    const narrative = this.suggestNarrative(withAspects, registry)
    return {
      ...backgrounds,
      name: this.suggestName(suggestedDraft),
      appearance: this.suggestAppearance(withAspects, registry),
      edges: this.suggestEdges(withRanks),
      ...ranks,
      aspects,
      resources: this.suggestResources(withAspects, registry),
      ...narrative,
    }
  }

  static tagsForDraft(draft, registry) {
    const post = normalizeTag(draft.post)
    const tags = new Set(CREATION_CATALOG.postTags[post] ?? [])
    for (const background of [draft.bloodline, draft.origin]) {
      for (const tag of CREATION_CATALOG.backgroundTags[normalizeTag(background)] ?? [])
        tags.add(tag)
    }
    for (const [section, keys] of [
      ['edges', WILDSEA.edges],
      ['skills', WILDSEA.skills],
    ]) {
      for (const key of keys) {
        if (!draft[section]?.[key]) continue
        for (const tag of section === 'edges'
          ? CREATION_CATALOG.edgeTags[key]
          : CREATION_CATALOG.skillTags[key])
          tags.add(tag)
      }
    }
    if (registry) {
      for (const uuid of draft.aspects ?? []) {
        const item = registry.aspects.get(uuid.split('.').at(-1))
        if (item)
          for (const tag of registry.tagsFor(item)) tags.add(tag)
      }
    }
    return tags
  }

  static tagScore(candidateTags = [], tags) {
    return candidateTags.filter((tag) => tags.has(tag)).length
  }

  // `grow` adds each pick's tags to the set, for the picks that come after
  static pickUnique(items, tags, count, { grow = false } = {}) {
    const result = []
    while (result.length < count) {
      const item = pickScored(items, tags, new Set(result))
      if (!item) break
      result.push(item.uuid)
      if (grow) for (const tag of item.synergyTags ?? []) tags.add(tag)
    }
    return result
  }
}

