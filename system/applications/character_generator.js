import { WILDSEA } from '../config.js'
import { CREATION_CATALOG, startingRankMax } from '../data/creation-catalog.js'
import { CharacterDraftModel } from '../data/character-draft.js'
import { CharacterCreationRegistry } from '../data/character-creation-registry.js'
import { SuggestionEngine } from '../data/suggestion-engine.js'
import { WildsailorComposer } from '../data/wildsailor-composer.js'

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api
const t = (key) => game.i18n.localize(`wildsea.GENERATOR.${key}`)
const steps = ['identity', 'ranks', 'aspects', 'resources', 'narrative']

export default class WildseaCharacterGenerator extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  constructor(options) {
    super(options)
    this.draft = new CharacterDraftModel()
    this.registry = new CharacterCreationRegistry()
    this.step = 0
  }

  static DEFAULT_OPTIONS = {
    id: 'wildsea-character-generator',
    classes: ['wildsea-sheet', 'wildsea-character-generator'],
    window: { title: 'wildsea.GENERATOR.title', resizable: true },
    position: { width: 760, height: 720 },
    actions: {
      selectBackground: function (_event, target) {
        const option = this.registry.backgrounds.find(
          (entry) => entry.uuid === target.dataset.uuid,
        )
        if (!option) throw new Error(`Unknown background option: ${target.dataset.uuid}`)
        this.draft.updateSource({ [option.kind]: option.name })
        const available = {
          aspects: this.registry.aspectOptions(this.draft),
          resources: this.registry.resourceOptions(this.draft),
          drives: this.registry.driveOptions(this.draft, 'drive'),
          mires: this.registry.driveOptions(this.draft, 'mire'),
        }
        this.draft.updateSource(
          Object.fromEntries(
            Object.entries(available).map(([kind, items]) => [
              kind,
              this.draft[kind].filter((uuid) =>
                items.some((item) => item.uuid === uuid),
              ),
            ]),
          ),
        )
        return this.render({ force: true })
      },
      setMode: function (_event, target) {
        this.draft.updateSource({ mode: target.dataset.mode })
        return this.render({ force: true })
      },
      suggestName: function () {
        this.draft.updateSource({ name: SuggestionEngine.suggestName(this.draft) })
        return this.render({ force: true })
      },
      suggestAppearance: function () {
        this.draft.updateSource({
          appearance: SuggestionEngine.suggestAppearance(this.draft, this.registry),
        })
        return this.render({ force: true })
      },
      adjustRank: function (_event, target) {
        this.draft.adjustRank(
          target.dataset.section,
          target.dataset.key,
          Number(target.dataset.delta),
        )
        return this.render({ force: true })
      },
      toggleSelection: function (_event, target) {
        const { kind, uuid } = target.dataset
        const maximum =
          kind === 'aspects'
            ? this.draft.budget.aspects
            : kind === 'resources'
              ? this.draft.budget.resources
              : 3
        this.draft.toggle(kind, uuid, maximum)
        return this.render({ force: true })
      },
      suggestStep: function () {
        return this.suggestCurrentStep()
      },
      suggestAll: function () {
        return this.suggestAll()
      },
      previousStep: function () {
        this.step = Math.max(0, this.step - 1)
        return this.render({ force: true })
      },
      nextStep: function () {
        this.step = Math.min(steps.length - 1, this.step + 1)
        return this.render({ force: true })
      },
      goToStep: function (_event, target) {
        this.step = Math.max(0, Math.min(steps.length - 1, Number(target.dataset.step)))
        return this.render({ force: true })
      },
      createCharacter: function (event) {
        event.preventDefault()
        return this.createCharacter()
      },
    },
  }

  static PARTS = {
    header: {
      template: 'systems/wildsea/templates/applications/character_generator_header.hbs',
    },
    step: {
      template: 'systems/wildsea/templates/applications/character_generator_step.hbs',
      templates: [
        'systems/wildsea/templates/applications/character_generator_rank.hbs',
      ],
    },
    footer: {
      template: 'systems/wildsea/templates/applications/character_generator_footer.hbs',
    },
  }

  async _prepareContext(options) {
    await this.registry.load()
    const context = await super._prepareContext(options)
    const backgroundGroups = ['bloodline', 'origin', 'post'].map((kind) => ({
      kind,
      label: game.i18n.localize(`wildsea.${kind}`),
      options: this.registry.backgrounds
        .filter((item) => item.kind === kind)
        .map((item) => ({
          ...item,
          selected: item.name === this.draft[kind],
        })),
    }))
    const budgets = this.draft.budgets
    const rankRows = (section, keys) =>
      keys.map((key) => ({
        key,
        label: game.i18n.localize(`wildsea.${key}`),
        value: this.draft[section][key],
        section,
        canDecrease:
          this.draft[section][key] >
          (section === 'languages' && key === 'lowSour' ? 3 : 0),
        canIncrease:
          this.draft[section][key] <
            startingRankMax(this.draft.budget, section, key) &&
          (section === 'edges'
            ? this.draft.edgeSpent < this.draft.budget.edges
            : this.draft.rankSpent < this.draft.budget.ranks),
      }))
    const mapOptions = (items, selected, maximum) =>
      items.map((item) => ({
        ...item,
        selected: selected.includes(item.uuid),
        disabled: !selected.includes(item.uuid) && selected.length >= maximum,
      }))

    return {
      ...context,
      title: t('title'),
      steps: steps.map((key, index) => ({
        key,
        label: t(key),
        index,
        number: index + 1,
        active: index === this.step,
        complete: this.isStepComplete(key),
      })),
      currentStep: steps[this.step],
      isIdentity: this.step === 0,
      isRanks: this.step === 1,
      isAspects: this.step === 2,
      isResources: this.step === 3,
      isNarrative: this.step === 4,
      isFirst: this.step === 0,
      isLast: this.step === steps.length - 1,
      name: this.draft.name,
      appearance: this.draft.appearance,
      mode: this.draft.mode,
      modes: Object.entries(CREATION_CATALOG.modes).map(([key, budget]) => ({
        key,
        label: t(key),
        selected: this.draft.mode === key,
        budget,
      })),
      backgroundGroups,
      edges: rankRows('edges', WILDSEA.edges),
      skills: rankRows('skills', WILDSEA.skills),
      languages: rankRows('languages', WILDSEA.languages),
      aspects: mapOptions(
        this.registry.aspectOptions(this.draft),
        this.draft.aspects,
        this.draft.budget.aspects,
      ).map((item) => ({
        ...item,
        trackSummary: item.trackMax
          ? game.i18n.format(t('aspectTrack'), { max: item.trackMax })
          : '',
      })),
      resources: mapOptions(
        this.registry.resourceOptions(this.draft),
        this.draft.resources,
        this.draft.budget.resources,
      ),
      drives: mapOptions(
        this.registry.driveOptions(this.draft, 'drive'),
        this.draft.drives,
        3,
      ),
      mires: mapOptions(
        this.registry.driveOptions(this.draft, 'mire'),
        this.draft.mires,
        3,
      ),
      budgets: Object.entries(budgets).map(([key, value]) => ({
        key,
        label: t(`${key}Budget`),
        spent: value.spent,
        total: value.total,
        complete: value.spent === value.total,
      })),
      edgeBudget: budgets.edges,
      rankBudget: budgets.ranks,
      aspectBudget: budgets.aspects,
      resourceBudget: budgets.resources,
      canCreate: this.draft.validateDraft(this.registry).length === 0,
    }
  }

  async _onRender(context, options) {
    await super._onRender(context, options)
    if (this.element.dataset.wildseaNameHandler) return
    this.element.dataset.wildseaNameHandler = 'true'
    this.element.addEventListener('change', (event) => {
      if (!['name', 'appearance'].includes(event.target.name)) return
      this.draft.updateSource({ [event.target.name]: event.target.value })
      this.render({ force: true })
    })
  }

  isStepComplete(step) {
    if (step === 'identity')
      return Boolean(this.draft.name.trim() && this.draft.bloodline && this.draft.origin && this.draft.post)
    if (step === 'ranks')
      return this.draft.budgets.edges.spent === this.draft.budgets.edges.total &&
        this.draft.budgets.ranks.spent === this.draft.budgets.ranks.total
    if (step === 'aspects')
      return this.draft.aspects.length === this.draft.budget.aspects
    if (step === 'resources')
      return this.draft.resources.length === this.draft.budget.resources
    return this.draft.drives.length === 3 && this.draft.mires.length === 3
  }

  async suggestCurrentStep() {
    const change = {}
    if (this.step === 0) {
      for (const kind of ['bloodline', 'origin', 'post']) {
        if (this.draft[kind]) continue
        const options = this.registry.backgrounds.filter((item) => item.kind === kind)
        change[kind] = options[Math.floor(Math.random() * options.length)]?.name ?? ''
      }
      const suggestedIdentity = { ...this.draft, ...change }
      if (!this.draft.name) change.name = SuggestionEngine.suggestName(suggestedIdentity)
      if (!this.draft.appearance)
        change.appearance = SuggestionEngine.suggestAppearance(
          suggestedIdentity,
          this.registry,
        )
    } else if (this.step === 1) {
      change.edges = SuggestionEngine.suggestEdges(this.draft)
      Object.assign(change, SuggestionEngine.suggestRanks(this.draft))
    } else if (this.step === 2) {
      change.aspects = SuggestionEngine.suggestAspects(this.draft, this.registry)
    } else if (this.step === 3) {
      change.resources = SuggestionEngine.suggestResources(this.draft, this.registry)
    } else {
      Object.assign(
        change,
        SuggestionEngine.suggestNarrative(this.draft, this.registry),
      )
    }
    this.draft.updateSource(change)
    return this.render({ force: true })
  }

  async suggestAll() {
    const suggestions = SuggestionEngine.randomizeAll(this.draft, this.registry)
    this.draft.updateSource(suggestions)
    return this.render({ force: true })
  }

  async createCharacter() {
    // a second click while the first save runs would create a second character
    if (this.creating) return
    const errors = this.draft.validateDraft(this.registry)
    if (errors.length) {
      ui.notifications.warn(t('incomplete'))
      return
    }
    this.creating = true
    try {
      await WildsailorComposer.create(this.draft, this.registry)
      await this.close()
    } finally {
      this.creating = false
    }
  }
}

