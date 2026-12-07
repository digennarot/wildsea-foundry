const PACKS = {
  backgrounds: 'wildsea.backgrounds',
  aspects: 'wildsea.character_aspects',
  resources: 'wildsea.resources',
  drives: 'wildsea.drives_mires',
}

const linkPattern =
  /@UUID\[Compendium\.wildsea\.(character_aspects|resources|drives_mires)\.Item\.([^\]]+)\]/g

const plainText = (html = '') =>
  html
    .replace(/@UUID\[[^\]]*\]\{([^}]*)\}/g, '$1')
    .replace(/@UUID\[[^\]]*\]/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim()

const preview = (text, maxLength = 220) =>
  text.length > maxLength ? `${text.slice(0, maxLength).trimEnd()}…` : text

// A background's details open with a description, then list linked items under headings
const introOf = (html = '') => html.split(/<h[1-6][\s>]/i)[0]

const boilerplate = /^[^.]*\.\s*(?:Trascinala|Drag onto)[^.]*\.\s*/i

const sectionsFor = (html = '') => {
  const sections = []
  const headingPattern = /<h[23][^>]*>([\s\S]*?)<\/h[23]>/gi
  const headings = [...html.matchAll(headingPattern)]
  for (let index = 0; index < headings.length; index++) {
    const heading = headings[index]
    const start = heading.index + heading[0].length
    const end = headings[index + 1]?.index ?? html.length
    const body = html.slice(start, end)
    const ids = [...body.matchAll(linkPattern)].map((match) => match[2])
    sections.push({ title: plainText(heading[1]), ids })
  }
  return sections
}

export class CharacterCreationRegistry {
  constructor() {
    this.backgrounds = []
    this.aspects = new Map()
    this.resources = new Map()
    this.drives = new Map()
    this.backgroundLinks = new Map()
    this.tagCache = new WeakMap()
    this.loaded = false
    this.loading = null
  }

  async load() {
    if (this.loaded) return this
    if (this.loading) return this.loading

    this.loading = this._load()
    try {
      await this.loading
      this.loaded = true
      return this
    } finally {
      this.loading = null
    }
  }

  async _load() {
    const pack = (key) => {
      const collection = game.packs.get(PACKS[key])
      if (!collection)
        throw new Error(`Character creation requires compendium ${PACKS[key]}`)
      return collection.getDocuments()
    }

    const [backgrounds, aspects, resources, drives] = await Promise.all([
      pack('backgrounds'),
      pack('aspects'),
      pack('resources'),
      pack('drives'),
    ])

    const linkedById = new Map(
      [...aspects, ...resources, ...drives].map((item) => [item.id, item]),
    )

    this.backgrounds = backgrounds
      .filter(
        (item) =>
          item.type === 'attribute' &&
          ['bloodline', 'origin', 'post'].includes(
            String(item.system.type).toLowerCase(),
          ),
      )
      .map((item) => {
        const intro = plainText(introOf(item.system.details)).replace(boilerplate, '')
        const linked = sectionsFor(item.system.details)
          .filter((section) => section.ids.length)
          .map((section) => {
            const names = section.ids
              .map((id) => linkedById.get(id)?.name)
              .filter(Boolean)
            return names.length ? `${section.title}: ${names.join(', ')}.` : ''
          })
          .filter(Boolean)
          .join(' ')
        const text = [intro, linked].filter(Boolean).join(' ')
        return {
          uuid: item.uuid,
          id: item.id,
          name: item.name,
          kind: String(item.system.type).toLowerCase(),
          description: text,
          summary: preview(text),
          tooltip: text,
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name))

    this.aspects = new Map(aspects.map((item) => [item.id, item]))
    this.resources = new Map(resources.map((item) => [item.id, item]))
    this.drives = new Map(drives.map((item) => [item.id, item]))

    for (const background of backgrounds) {
      if (!this.backgrounds.some((entry) => entry.id === background.id)) continue
      this.backgroundLinks.set(
        background.id,
        sectionsFor(background.system.details),
      )
    }
  }

  backgroundFor(kind, name) {
    return this.backgrounds.find(
      (item) => item.kind === kind && item.name === name,
    )
  }

  selectedBackgrounds(draft) {
    return ['bloodline', 'origin', 'post']
      .map((kind) => this.backgroundFor(kind, draft[kind]))
      .filter(Boolean)
  }

  linkedOptions(draft, sectionNames, collection, minimum = 0, predicate = () => true) {
    const ids = new Set()
    const backgrounds = this.selectedBackgrounds(draft)
    for (const background of backgrounds) {
      for (const section of this.backgroundLinks.get(background.id) ?? []) {
        if (sectionNames.some((name) => section.title.toLowerCase().includes(name)))
          for (const id of section.ids) ids.add(id)
      }
    }
    const linked = [...ids]
      .map((id) => collection.get(id))
      .filter((item) => item && predicate(item))
    const extra =
      backgrounds.length === 3 && linked.length < minimum
        ? [...collection.values()].filter((item) => !ids.has(item.id) && predicate(item))
        : []
    return [...linked, ...extra]
      .map((item) => ({
        uuid: item.uuid,
        id: item.id,
        name: item.name,
        type: item.system.type ?? '',
        typeLabel: item.system.type
          ? game.i18n.localize(`wildsea.${item.system.type}`)
          : '',
        tags: item.system.tags ?? '',
        trackMax: item.system.track?.max ?? 0,
        description: preview(plainText(item.system.details)),
        tooltip: plainText(item.system.details),
        synergyTags: this.tagsFor(item),
      }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  aspectOptions(draft) {
    return this.linkedOptions(
      draft,
      [
        'tratti',
        'traits',
        'attrezzatura',
        'equipment',
        'gear',
        'famigli',
        'familiar',
        'companion',
      ],
      this.aspects,
    )
  }

  resourceOptions(draft) {
    return this.linkedOptions(
      draft,
      ['risorse', 'resources'],
      this.resources,
      draft.budget.resources,
    )
  }

  driveOptions(draft, kind) {
    const match = kind === 'drive' ? ['motivazioni', 'drives'] : ['fardelli', 'mires']
    return this.linkedOptions(
      draft,
      match,
      this.drives,
      3,
      (item) => String(item.system.type).toLowerCase() === kind,
    )
  }

  // one search per item: the options are rebuilt on every click of the wizard
  tagsFor(item) {
    if (!this.tagCache.has(item)) this.tagCache.set(item, this.findTags(item))
    return this.tagCache.get(item)
  }

  findTags(item) {
    const text = normalizeText(
      `${item.name} ${item.system.type ?? ''} ${plainText(item.system.details)}`,
    )
    const terms = {
      combat: ['combatt', 'arma', 'danno', 'attacc', 'weapon', 'damage', 'attack'],
      craft: ['creare', 'costru', 'ripar', 'attrezz', 'craft', 'build', 'repair'],
      exploration: ['esplor', 'viagg', 'rovist', 'percorso', 'explor', 'salvag'],
      healing: ['curare', 'guar', 'medic', 'chirurg', 'heal', 'medical', 'surgeon'],
      nature: ['fung', 'piant', 'cacci', 'raccolt', 'selva', 'mushroom', 'plant', 'wild'],
      resources: ['material', 'risorsa', 'recuper', 'campion', 'resource', 'specimen'],
      sea: ['mare', 'onda', 'nave', 'nautic', 'sea', 'wave', 'ship'],
      spirituality: ['spirit', 'sussurr', 'fantasm', 'whisper', 'ghost'],
      stealth: ['nascond', 'furtiv', 'invisib', 'hide', 'stealth'],
      social: ['persuad', 'convinc', 'amici', 'contatt', 'persuad', 'contact'],
      knowledge: ['conosc', 'stud', 'segreto', 'ricord', 'knowledge', 'study', 'secret', 'chart', 'map'],
      agility: ['salt', 'veloc', 'agil', 'scatt', 'jump', 'agile'],
      resilience: ['resist', 'robust', 'diffic', 'resist', 'tough'],
      strength: ['forza', 'forte', 'sping', 'strength', 'strong'],
      weapons: ['lama', 'spada', 'fucile', 'frecc', 'blade', 'sword', 'weapon'],
      travel: ['viagg', 'rotta', 'navig', 'travel', 'route'],
      awareness: ['ved', 'percep', 'senso', 'see', 'sense'],
      deception: ['ingann', 'menzogn', 'imbrogl', 'deceiv', 'lie'],
      precision: ['precis', 'mira', 'bersagli', 'precision', 'aim'],
      survival: ['sopravviv', 'selvagg', 'caccia', 'surviv', 'hunt'],
      growth: ['cresc', 'germin', 'fior', 'grow', 'bloom'],
      planning: ['pian', 'strateg', 'plan', 'strategy'],
      passion: ['passion', 'furia', 'iracond', 'fury'],
      intimidation: ['intimid', 'spavent', 'minacci', 'threat'],
      ruins: ['rovina', 'antich', 'pre-verdeggiant', 'ruin', 'ancient'],
      alchemy: ['alchem', 'chimic', 'pozion', 'alchemy', 'chemical'],
      finesse: ['elegan', 'destrezz', 'agil', 'finesse', 'grace'],
    }
    return Object.entries(terms)
      .filter(([, needles]) => needles.some((needle) => text.includes(needle)))
      .map(([tag]) => tag)
  }
}

export const normalizeText = (value = '') =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

