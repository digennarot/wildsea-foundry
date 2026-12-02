export default class WildseaItem extends Item {
  static getDefaultArtwork(data) {
    // types without their own icon (all items so far, and module types)
    // keep Foundry's default icon
    const img = CONFIG.wildsea.defaultTokens[data.type]
    return img ? { img } : super.getDefaultArtwork(data)
  }
}
