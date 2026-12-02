import WildseaItemSheet from './item.js'

export default class WildseaResourceSheet extends WildseaItemSheet {
  static DEFAULT_OPTIONS = { position: { width: 500, height: 'auto' } }

  static PARTS = WildseaItemSheet.part('resource.hbs')
}
