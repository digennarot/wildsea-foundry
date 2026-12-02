import { renderDialog } from '../../dialog.js'
import { clamp, markTrack } from '../../helpers.js'
import { WILDSEA } from '../../config.js'

// Boxes of a track written as groups, such as "3,2" or "3|2"
const trackMax = (groups) =>
  groups.split(/[,\|]/).reduce((total, group) => total + (parseInt(group) || 0), 0)

export class WildseaTrackDatabase extends Collection {
  getTrackData() {
    return game.settings.get('wildsea', 'activeTracks')
  }

  async showTrackDialog(title, data = {}) {
    return await renderDialog(
      game.i18n.localize(title),
      this.handleDialogData,
      { ...data, config: WILDSEA },
      '/systems/wildsea/templates/applications/tracks/dialog.hbs',
    )
  }

  handleDialogData(form) {
    const groups = form.groups.value
      .trim()
      .split(',')
      .map((v) => v.trim())
      .join(',')
    return {
      label: form.label.value.trim(),
      groups,
      visibility: form.visibility.value,
    }
  }

  addTrack(data = {}) {
    const { label, groups } = data
    if (label.trim() === '' || groups === '')
      return ui.notifications.warn(
        game.i18n.localize('wildsea.TRACKS.requiredFields'),
      )

    const tracks = this.getTrackData()
    const max = trackMax(groups)
    const newTrack = {
      id: foundry.utils.randomID(),
      ...data,
      value: 0,
      burn: 0,
      max,
    }
    tracks[newTrack.id] = newTrack
    game.settings.set('wildsea', 'activeTracks', tracks)
  }

  updateTrack(id, data = {}) {
    const { label, groups } = data
    if (label.trim() === '' || groups === '')
      return ui.notifications.warn(
        game.i18n.localize('wildsea.TRACKS.requiredFields'),
      )

    const tracks = this.getTrackData()
    const max = trackMax(groups)
    const burn = clamp(tracks[id].burn, max)
    const value = clamp(tracks[id].value, max)

    tracks[id] = {
      ...tracks[id],
      ...data,
      burn,
      value,
      max,
    }
    game.settings.set('wildsea', 'activeTracks', tracks)
  }

  moveTrack(id, newIndex) {
    const tracks = Object.values(this.getTrackData())
    const item = tracks.find((c) => c.id === id)
    if (!item) return

    tracks.splice(tracks.indexOf(item), 1)
    tracks.splice(newIndex, 0, item)
    const newData = Object.fromEntries(tracks.map((c) => [c.id, c]))
    game.settings.set('wildsea', 'activeTracks', newData)
  }

  deleteTrack(id) {
    const tracks = this.getTrackData()
    delete tracks[id]
    game.settings.set('wildsea', 'activeTracks', tracks)
  }

  markTrack(id, burn = false, amount = 1) {
    const tracks = this.getTrackData()
    tracks[id] = { ...tracks[id], ...markTrack(tracks[id], amount, burn) }
    game.settings.set('wildsea', 'activeTracks', tracks)
  }

  refresh() {
    this.clear()

    for (const track of Object.values(this.getTrackData()))
      this.set(track.id, track)

    if (canvas.ready) {
      game.wildsea.trackPanel.render(true)
    }
  }
}
