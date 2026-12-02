import { WILDSEA } from '../config.js'
import * as Dice from '../dice.js'
import { renderTemplate } from '../helpers.js'

const blankPool = {
  edge: '',
  skillLanguage: '',
  advantage: 0,
  cut: 0,
}

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

// The player's dice pool: an edge, a skill or language, advantage and cut,
// rolled for the user's own character
export default class WildseaDicePool extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  constructor(options) {
    super(options)
    this.dicePool = { ...blankPool }
  }

  static DEFAULT_OPTIONS = {
    id: 'user-dice-pool',
    tag: 'form',
    classes: ['wildsea-sheet'],
    window: { title: 'wildsea.dicePoolTitle' },
    position: { width: 400, height: 'auto' },
    form: {
      handler: function (_event, _form, formData) {
        this.dicePool = { ...this.dicePool, ...formData.object }
      },
      submitOnChange: true,
      closeOnSubmit: false,
    },
    actions: {
      roll: function () {
        this.doRoll({ ...this.dicePool })
        this.dicePool = { ...blankPool }
        return this.close()
      },
      cancel: function () {
        return this.close()
      },
    },
  }

  static PARTS = {
    form: { template: 'systems/wildsea/templates/applications/dice_pool.hbs' },
  }

  _canRender(options) {
    super._canRender(options)
    this.actor = game.user.character
    if (!this.actor) {
      ui.notifications.error(game.i18n.localize('wildsea.userNotFound'))
      game.user.sheet.render({ force: true })
      return false
    }
    // shown by Foundry as a warning, and the pool stays closed
    if (!this.actor.isOwner)
      throw new Error(game.i18n.localize('wildsea.userNotPermitted'))
  }

  async _prepareContext(options) {
    const context = { ...this.dicePool, config: WILDSEA }
    const system = this.actor.system
    const option = (key, value) =>
      game.i18n.localize('wildsea.diceRating', {
        label: game.i18n.localize(`wildsea.${key}`),
        value: value || 0,
      })

    context.edgeOptions = Object.fromEntries(
      WILDSEA.edges.map((e) => [e, option(e, system.edges[e])]),
    )
    context.skillOptions = Object.fromEntries(
      WILDSEA.skills.map((s) => [`skills.${s}`, option(s, system.skills[s])]),
    )
    context.languageOptions = Object.fromEntries(
      WILDSEA.languages.map((l) => [
        `languages.${l}`,
        option(l, system.languages[l]),
      ]),
    )
    context.advantageOptions = Object.fromEntries(
      [0, 1, 2].map((n) => [n, `+${n}d`]),
    )
    return context
  }

  async toggle() {
    return this.rendered ? this.close() : this.render({ force: true })
  }

  async doRoll(dicePool) {
    const system = this.actor.system

    dicePool.edgeDice = system.edges[dicePool.edge] || 0
    const [skillType, skillKey] = (dicePool.skillLanguage || '').split('.')
    dicePool.skillType = skillType.slice(0, -1)
    dicePool.skillKey = skillKey
    dicePool.skillDice = system[skillType]?.[skillKey] || 0
    dicePool.advantageDice = parseInt(dicePool.advantage)

    const [roll, outcome] = await Dice.rollPool(dicePool)

    const chatData = {
      author: game.user.id,
      speaker: ChatMessage.getSpeaker(),
      content: await renderTemplate(
        'systems/wildsea/templates/chat/roll.hbs',
        outcome,
      ),
      rolls: [roll],
      sound: CONFIG.sounds.dice,
    }
    ChatMessage.create(chatData)
  }

  async setEdge(edge) {
    this.dicePool.edge = edge
    return this.render({ force: true })
  }

  async setSkill(skill) {
    this.dicePool.skillLanguage = `skills.${skill}`
    return this.render({ force: true })
  }

  async setLanguage(language) {
    this.dicePool.skillLanguage = `languages.${language}`
    return this.render({ force: true })
  }
}
