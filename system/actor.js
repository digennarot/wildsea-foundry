import { clamp } from './helpers.js'

export default class WildseaActor extends Actor {
  static getDefaultArtwork(data) {
    // actor types added by modules (such as the ship combat companion) keep
    // Foundry's default artwork
    const img = CONFIG.wildsea.defaultTokens[data.type]
    if (!img) return super.getDefaultArtwork(data)
    return { img, texture: { src: img } }
  }

  prepareBaseData() {
    super.prepareBaseData()

    if (this.type === 'ship') this.prepareShipBaseData()
  }

  prepareShipBaseData() {
    for (const item of this.items.filter((i) =>
      ['design', 'fitting', 'undercrew'].includes(i.type),
    )) {
      for (const ratingMod of item.system.ratingMods) {
        // a mod saved without a rating must not break the whole ship
        const rating = this.system.ratings[ratingMod.rating]
        if (!rating) continue

        rating.max = clamp(rating.max + (parseInt(ratingMod.value) || 0), 8)
      }
    }
  }

  async _preCreate(data, options, user) {
    await super._preCreate(data, options, user)
    if (data.type === 'player' || data.type === 'ship') {
      const prototypeToken = {
        sight: { enabled: true },
        actorLink: true,
        disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY,
      }
      return this.updateSource({ prototypeToken })
    }
  }
}
