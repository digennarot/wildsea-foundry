import { renderDialog } from '../../dialog.js'
import { clamp, markTrack } from '../../helpers.js'
import { WILDSEA } from '../../config.js'
import { parseGroups } from './track.js'

// Boxes of a track written as groups, such as "3,2" or "3|2"
const trackMax = (groups) => parseGroups(groups).reduce((total, group) => total + group, 0)

const validTrack = (label, groups) => {
  const max = trackMax(groups)
  if (String(label ?? '').trim() && max > 0) return max
  ui.notifications.warn(game.i18n.localize('wildsea.TRACKS.requiredFields'))
  return 0
}

export class WildseaTrackDatabase extends Collection {
  // Changes run one after another: each one reads the list the previous one
  // saved, so two quick clicks cannot overwrite each other.
  // shortcut: the queue is per browser, so two GMs changing tracks at the
  // same moment can overwrite each other; upgrade if a table runs two GMs.
  queue = Promise.resolve()

  getTrackData() {
    return game.settings.get('wildsea', 'activeTracks')
  }

  // `change` gets a copy of the saved list and returns the list to save
  edit(change) {
    this.queue = this.queue
      .then(async () => {
        const next = change(foundry.utils.deepClone(this.getTrackData()))
        if (next) await game.settings.set('wildsea', 'activeTracks', next)
      })
      .catch((error) => console.error('wildsea | track change failed', error))
    return this.queue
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
    const max = validTrack(label, groups)
    if (!max) return

    return this.edit((tracks) => {
      const newTrack = {
        id: foundry.utils.randomID(),
        ...data,
        value: 0,
        burn: 0,
        max,
      }
      tracks[newTrack.id] = newTrack
      return tracks
    })
  }

  updateTrack(id, data = {}) {
    const { label, groups } = data
    const max = validTrack(label, groups)
    if (!max) return

    return this.edit((tracks) => {
      if (!tracks[id]) return null
      tracks[id] = {
        ...tracks[id],
        ...data,
        burn: clamp(tracks[id].burn, max),
        value: clamp(tracks[id].value, max),
        max,
      }
      return tracks
    })
  }

  moveTrack(id, newIndex) {
    return this.edit((tracks) => {
      const list = Object.values(tracks)
      const item = list.find((c) => c.id === id)
      if (!item) return null

      list.splice(list.indexOf(item), 1)
      list.splice(newIndex, 0, item)
      return Object.fromEntries(list.map((c) => [c.id, c]))
    })
  }

  deleteTrack(id) {
    return this.edit((tracks) => {
      delete tracks[id]
      return tracks
    })
  }

  markTrack(id, burn = false, amount = 1) {
    return this.edit((tracks) => {
      // another GM may have deleted the track while this panel was open
      if (!tracks[id]) return null
      tracks[id] = { ...tracks[id], ...markTrack(tracks[id], amount, burn) }
      return tracks
    })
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
