import { clickModifiers } from '../../helpers.js'
import WildseaTrack from './track.js'
import SortableJS from '../../lib/sortable.complete.esm.js'

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api

const db = () => game.wildsea.trackDatabase
const trackId = (target) => target.closest('.track').dataset.trackId

export class WildseaTrackPanel extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  constructor(trackDb, options) {
    super(options)
    this.db = trackDb
  }

  static DEFAULT_OPTIONS = {
    id: 'wildsea-tracks-panel',
    window: { frame: false, positioned: false },
    actions: {
      addTrack: function (event) {
        return this.addTrack(event)
      },
      // labels and slots are shown to players too, but only the GM edits
      editTrack: function (_event, target) {
        if (game.user.isGM) return this.editTrack(trackId(target))
      },
      deleteTrack: function (_event, target) {
        return db().deleteTrack(trackId(target))
      },
      markTrack: function (event, target) {
        if (game.user.isGM) return db().markTrack(trackId(target), clickModifiers(event))
      },
    },
  }

  static PARTS = {
    panel: { template: 'systems/wildsea/templates/applications/tracks/panel.hbs' },
  }

  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    return {
      ...context,
      options: { editable: game.user.isGM },
      tracks: await this.prepareTracks(),
      position: game.settings.get('wildsea', 'trackPosition'),
    }
  }

  async prepareTracks() {
    return db().contents.map((track) => new WildseaTrack(track))
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options)
    if (!game.user.isGM) return
    // a right click clears what a left click marks
    this.element.addEventListener('contextmenu', (event) => {
      const slots = event.target.closest('[data-action="markTrack"]')
      if (!slots) return
      event.preventDefault()
      db().markTrack(trackId(slots), clickModifiers(event), -1)
    })
  }

  async _onRender(context, options) {
    await super._onRender(context, options)
    if (!game.user.isGM) return
    new SortableJS(this.element.querySelector('.track-list'), {
      animation: 200,
      direction: 'vertical',
      draggable: '.track',
      dragClass: 'drag-preview',
      ghostClass: 'drag-gap',
      onEnd: (event) =>
        db().moveTrack(event.item.dataset.trackId, event.newDraggableIndex),
    })
  }

  async addTrack(event) {
    event.preventDefault()

    const data = await game.wildsea.trackDatabase.showTrackDialog(
      'wildsea.TRACKS.addTrack',
    )
    if (data.cancelled) return

    game.wildsea.trackDatabase.addTrack({ ...data })
  }

  async editTrack(id) {
    const data = await db().showTrackDialog('wildsea.TRACKS.editTrack', db().get(id))
    if (data.cancelled) return
    db().updateTrack(id, data)
  }
}
